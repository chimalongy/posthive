import { query } from '@/lib/db';
import { getSessionUser } from '@/lib/auth';
import { findTikTokChannel } from '@/lib/buffer';
import {
  findAnaellaYouTubeChannel,
  createAnaellaConnectSession,
} from '@/lib/anaella';

const SAFE_CREDENTIAL_FIELDS = new Set([
  'appId',
  'apiKey',
  'instanceUrl',
  'channelId',
  'channelName',
  'channelHandle',
  'channelUrl',
  'service',
  'screenName',
  'username',
  'displayName',
  'pageName',
]);

function sanitizeCredentials(creds) {
  if (!creds || typeof creds !== 'object') return {};
  const safe = {};
  for (const key of SAFE_CREDENTIAL_FIELDS) {
    if (creds[key] !== undefined) safe[key] = creds[key];
  }
  return safe;
}

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const userId = user.id;

  try {
    const res = await query(
      'SELECT id, platform, connected_at, is_active, credentials FROM connected_platforms WHERE user_id = $1 AND is_active = true',
      [userId]
    );
    const platforms = (res.rows || []).map((row) => ({
      ...row,
      credentials: sanitizeCredentials(row.credentials),
    }));
    return Response.json({ platforms });
  } catch (error) {
    console.error('Failed to get platforms:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(request) {
  const user = await getSessionUser();
  if (!user) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const userId = user.id;

  try {
    const body = await request.json();
    const { platform, credentials } = body;

    if (!platform || !credentials) {
      return Response.json({ error: 'Missing platform or credentials' }, { status: 400 });
    }

    // Trim all string credential values to prevent space-related errors
    const trimmedCredentials = {};
    for (const [key, value] of Object.entries(credentials)) {
      trimmedCredentials[key] = typeof value === 'string' ? value.trim() : value;
    }

    // For YouTube (via Anaella), verify/connect first before writing active credentials
    if (platform !== 'youtube') {
      await query(
        `INSERT INTO connected_platforms (user_id, platform, credentials, is_active, connected_at)
         VALUES ($1, $2, $3::jsonb, true, NOW())
         ON CONFLICT (user_id, platform)
         DO UPDATE SET credentials = EXCLUDED.credentials, is_active = true, connected_at = NOW()`,
        [userId, platform, JSON.stringify(trimmedCredentials)]
      );
    }

    if (platform === 'facebook') {
      const redirectUrl = `/api/facebook/authorize?appId=${encodeURIComponent(trimmedCredentials.appId)}`;
      return Response.json({ success: true, redirectUrl });
    }

    if (platform === 'tiktok') {
      const { bufferApiKey, channelId } = trimmedCredentials;

      if (!bufferApiKey) {
        return Response.json({ error: 'Buffer API Key is required to connect TikTok' }, { status: 400 });
      }

      try {
        const { channel, organizationId } = await findTikTokChannel(bufferApiKey, channelId);

        const updatedCredentials = {
          bufferApiKey,
          channelId: channel.id,
          channelName: channel.name || channel.displayName || 'TikTok',
          channelAvatar: channel.avatar || null,
          organizationId,
          service: 'tiktok',
        };

        await query(
          `UPDATE connected_platforms 
           SET credentials = $1::jsonb, is_active = true, connected_at = NOW() 
           WHERE user_id = $2 AND platform = $3`,
          [JSON.stringify(updatedCredentials), userId, 'tiktok']
        );

        return Response.json({
          success: true,
          channel: {
            id: channel.id,
            name: channel.name || channel.displayName,
          },
        });
      } catch (err) {
        console.error('Failed to verify TikTok via Buffer:', err);
        return Response.json({ error: err.message || 'Failed to connect TikTok via Buffer API' }, { status: 400 });
      }
    }

    if (platform === 'youtube') {
      const { anaellaApiKey, channelId, syncFromAnaella } = trimmedCredentials;
      let resolvedApiKey = anaellaApiKey;

      // Support post-OAuth return sync using the previously stored Anaella API key
      if (!resolvedApiKey && syncFromAnaella) {
        const existingRes = await query(
          "SELECT credentials FROM connected_platforms WHERE user_id = $1 AND platform = 'youtube'",
          [userId]
        );
        resolvedApiKey = existingRes.rows[0]?.credentials?.anaellaApiKey || '';
      }

      if (!resolvedApiKey) {
        return Response.json(
          { error: 'Anaella API Key is required to connect YouTube' },
          { status: 400 }
        );
      }

      try {
        const channel = await findAnaellaYouTubeChannel(resolvedApiKey, channelId || null);

        const updatedCredentials = {
          anaellaApiKey: resolvedApiKey,
          channelId: channel.id,
          channelName: channel.name || channel.handle || 'YouTube',
          channelHandle: channel.handle || null,
          channelUrl: channel.url || null,
          channelAvatar: channel.imageUrl || null,
          service: 'anaella',
        };

        await query(
          `INSERT INTO connected_platforms (user_id, platform, credentials, is_active, connected_at)
           VALUES ($1, $2, $3::jsonb, true, NOW())
           ON CONFLICT (user_id, platform)
           DO UPDATE SET credentials = EXCLUDED.credentials, is_active = true, connected_at = NOW()`,
          [userId, 'youtube', JSON.stringify(updatedCredentials)]
        );

        return Response.json({
          success: true,
          channel: {
            id: channel.id,
            name: updatedCredentials.channelName,
            handle: updatedCredentials.channelHandle,
            url: updatedCredentials.channelUrl,
          },
        });
      } catch (err) {
        if (err.code === 'CHANNEL_NOT_FOUND' || err.code === 'NEEDS_RECONNECT') {
          // Persist the Anaella API key temporarily so the return callback can finish linking
          await query(
            `INSERT INTO connected_platforms (user_id, platform, credentials, is_active, connected_at)
             VALUES ($1, $2, $3::jsonb, false, NOW())
             ON CONFLICT (user_id, platform)
             DO UPDATE SET credentials = EXCLUDED.credentials, is_active = false, connected_at = NOW()`,
            [
              userId,
              'youtube',
              JSON.stringify({
                anaellaApiKey: resolvedApiKey,
                ...(channelId ? { channelId } : {}),
                service: 'anaella',
              }),
            ]
          );

          try {
            const appUrl = (process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000').replace(/\/$/, '');
            const returnUrl = `${appUrl}/dashboard/platforms?anaella_youtube=1`;
            const session = await createAnaellaConnectSession(resolvedApiKey, {
              returnUrl,
              channelId: err.channel?.id || null,
              appName: 'PostHive',
            });
            return Response.json({ success: true, redirectUrl: session.url });
          } catch (sessionErr) {
            console.error('Failed to create Anaella connect session:', sessionErr);
            return Response.json(
              { error: err.message || sessionErr.message || 'Failed to start YouTube connection in Anaella' },
              { status: 400 }
            );
          }
        }

        console.error('Failed to verify YouTube via Anaella:', err);
        return Response.json(
          { error: err.message || 'Failed to connect YouTube via Anaella API' },
          { status: 400 }
        );
      }
    }

    if (platform === 'twitter') {
      const redirectUrl = `/api/twitter/authorize?apiKey=${encodeURIComponent(trimmedCredentials.apiKey)}`;
      return Response.json({ success: true, redirectUrl });
    }

    if (platform === 'bluesky') {
      const { identifier, password } = trimmedCredentials;
      if (!identifier || !password) {
        return Response.json({ error: 'Missing Bluesky identifier or password' }, { status: 400 });
      }

      // Verify app password immediately by creating a session
      const verifyRes = await fetch('https://bsky.social/xrpc/com.atproto.server.createSession', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier, password }),
      });

      if (!verifyRes.ok) {
        const errData = await verifyRes.json().catch(() => ({}));
        const errMsg = errData.message ?? 'Invalid handle or App Password.';
        return Response.json({ error: `Bluesky authentication failed: ${errMsg}` }, { status: 400 });
      }

      const sessionData = await verifyRes.json();
      const updatedCredentials = {
        ...trimmedCredentials,
        session: {
          did: sessionData.did,
          handle: sessionData.handle,
          accessJwt: sessionData.accessJwt,
          refreshJwt: sessionData.refreshJwt,
        }
      };

      // Update with session details and activate
      await query(
        `UPDATE connected_platforms 
         SET credentials = $1::jsonb, is_active = true, connected_at = NOW() 
         WHERE user_id = $2 AND platform = $3`,
        [JSON.stringify(updatedCredentials), userId, 'bluesky']
      );

      return Response.json({ success: true });
    }

    if (platform === 'mastodon') {
      const { instanceUrl } = trimmedCredentials;
      if (!instanceUrl) {
        return Response.json({ error: 'Missing Mastodon instance URL' }, { status: 400 });
      }

      // Normalize URL
      let normalizedUrl = instanceUrl;
      if (!/^https?:\/\//i.test(normalizedUrl)) {
        normalizedUrl = `https://${normalizedUrl}`;
      }
      normalizedUrl = normalizedUrl.replace(/\/$/, '');

      const appUrl = (process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000').replace(/\/$/, '');
      const redirectUri = `${appUrl}/api/mastodon/callback`;

      // Dynamic app registration on the user's specific instance
      const regRes = await fetch(`${normalizedUrl}/api/v1/apps`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          client_name: 'PostHive',
          redirect_uris: redirectUri,
          scopes: 'read write',
          website: appUrl,
        }),
      });

      if (!regRes.ok) {
        const errText = await regRes.text();
        return Response.json({ error: `Failed to register App on instance ${normalizedUrl}: ${errText}` }, { status: 400 });
      }

      const regData = await regRes.json();
      const { client_id, client_secret } = regData;

      const updatedCredentials = {
        ...trimmedCredentials,
        instanceUrl: normalizedUrl,
        clientId: client_id,
        clientSecret: client_secret,
      };

      await query(
        `UPDATE connected_platforms 
         SET credentials = $1::jsonb 
         WHERE user_id = $2 AND platform = $3`,
        [JSON.stringify(updatedCredentials), userId, 'mastodon']
      );

      const authorizeUrl = `${normalizedUrl}/oauth/authorize?client_id=${encodeURIComponent(client_id)}&redirect_uri=${encodeURIComponent(redirectUri)}&response_type=code&scope=read+write&state=${encodeURIComponent(normalizedUrl)}`;

      return Response.json({ success: true, redirectUrl: authorizeUrl });
    }

    return Response.json({ success: true });
  } catch (error) {
    console.error('Failed to post platform credentials:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
}

export async function DELETE(request) {
  const user = await getSessionUser();
  if (!user) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const userId = user.id;

  try {
    const body = await request.json();
    const { id } = body;

    if (!id) {
      return Response.json({ error: 'Missing id' }, { status: 400 });
    }

    await query(
      'DELETE FROM connected_platforms WHERE id = $1 AND user_id = $2',
      [id, userId]
    );

    return Response.json({ success: true });
  } catch (error) {
    console.error('Failed to delete platform:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
}
