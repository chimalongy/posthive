import { createClient as createServerClient } from '@/lib/supabaseServer';

export async function GET() {
  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const userId = user.id;

  const { data, error } = await supabase
    .from('connected_platforms')
    .select('id, platform, connected_at, is_active, credentials')
    .eq('user_id', userId)
    .eq('is_active', true);

  if (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }

  return Response.json({ platforms: data || [] });
}

export async function POST(request) {
  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const userId = user.id;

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

  const { data: existing } = await supabase
    .from('connected_platforms')
    .select('id')
    .eq('user_id', userId)
    .eq('platform', platform)
    .maybeSingle();

  if (existing) {
    const { error } = await supabase
      .from('connected_platforms')
      .update({ credentials: trimmedCredentials, is_active: true, connected_at: new Date().toISOString() })
      .eq('id', existing.id);

    if (error) {
      return Response.json({ error: error.message }, { status: 500 });
    }
  } else {
    const { error } = await supabase
      .from('connected_platforms')
      .insert({ user_id: userId, platform, credentials: trimmedCredentials });

    if (error) {
      return Response.json({ error: error.message }, { status: 500 });
    }
  }

  if (platform === 'facebook') {
    const redirectUrl = `/api/facebook/authorize?appId=${encodeURIComponent(trimmedCredentials.appId)}`;
    return Response.json({ success: true, redirectUrl });
  }

  if (platform === 'tiktok') {
    const redirectUrl = `/api/tiktok/authorize?client_key=${encodeURIComponent(trimmedCredentials.clientKey)}&is_sandbox=${trimmedCredentials.isSandbox}`;
    return Response.json({ success: true, redirectUrl });
  }

  if (platform === 'youtube') {
    const redirectUrl = `/api/youtube/authorize?clientId=${encodeURIComponent(trimmedCredentials.clientId)}`;
    return Response.json({ success: true, redirectUrl });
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
    const { error: updateError } = await supabase
      .from('connected_platforms')
      .update({
        credentials: updatedCredentials,
        is_active: true,
        connected_at: new Date().toISOString()
      })
      .eq('user_id', userId)
      .eq('platform', 'bluesky');

    if (updateError) {
      return Response.json({ error: updateError.message }, { status: 500 });
    }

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

    const { error: updateError } = await supabase
      .from('connected_platforms')
      .update({ credentials: updatedCredentials })
      .eq('user_id', userId)
      .eq('platform', 'mastodon');

    if (updateError) {
      return Response.json({ error: updateError.message }, { status: 500 });
    }

    const authorizeUrl = `${normalizedUrl}/oauth/authorize?client_id=${encodeURIComponent(client_id)}&redirect_uri=${encodeURIComponent(redirectUri)}&response_type=code&scope=read+write&state=${encodeURIComponent(normalizedUrl)}`;

    return Response.json({ success: true, redirectUrl: authorizeUrl });
  }

  return Response.json({ success: true });
}

export async function DELETE(request) {
  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const userId = user.id;

  const body = await request.json();
  const { id } = body;

  if (!id) {
    return Response.json({ error: 'Missing id' }, { status: 400 });
  }

  const { error } = await supabase
    .from('connected_platforms')
    .delete()
    .eq('id', id)
    .eq('user_id', userId);

  if (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }

  return Response.json({ success: true });
}
