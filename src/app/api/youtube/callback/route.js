import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { query } from '@/lib/db';

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get('code');
  const returnedState = searchParams.get('state');
  const oauthError = searchParams.get('error');

  if (oauthError) {
    return NextResponse.redirect(new URL(`/dashboard/platforms?error=${encodeURIComponent(oauthError)}`, request.url));
  }

  const cookieStore = await cookies();
  const rawState = cookieStore.get('yt_oauth_state')?.value;
  if (!code || !returnedState || !rawState) {
    return NextResponse.redirect(new URL('/dashboard/platforms?error=Missing+YouTube+OAuth+parameters', request.url));
  }

  try {
    const stateData = JSON.parse(rawState);
    if (stateData.state !== returnedState) {
      throw new Error('Invalid YouTube OAuth state');
    }

    const dbRes = await query(
      "SELECT credentials FROM connected_platforms WHERE user_id = $1 AND platform = 'youtube'",
      [stateData.userId]
    );
    const stored = dbRes.rows[0]?.credentials;
    if (!stored?.clientSecret) {
      throw new Error('Google OAuth credentials not found. Save your Client ID and Client Secret first.');
    }

    const appUrl = (process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000').replace(/\/$/, '');
    const redirectUri = `${appUrl}/api/youtube/callback`;
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: stateData.clientId,
        client_secret: stored.clientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      }),
    });
    const tokenData = await tokenRes.json();
    if (!tokenRes.ok || !tokenData.access_token) {
      throw new Error(tokenData.error_description || tokenData.error || 'YouTube token exchange failed');
    }

    const channelRes = await fetch(
      'https://www.googleapis.com/youtube/v3/channels?part=id,snippet&mine=true',
      { headers: { Authorization: `Bearer ${tokenData.access_token}` } }
    );
    const channelData = await channelRes.json();
    if (!channelRes.ok) {
      throw new Error(channelData.error?.message || 'Failed to read YouTube channel');
    }

    const channel = channelData.items?.[0];
    if (!channel) {
      throw new Error('No YouTube channel is associated with this Google account');
    }

    const credentials = {
      clientId: stateData.clientId,
      clientSecret: stored.clientSecret,
      accessToken: tokenData.access_token,
      refreshToken: tokenData.refresh_token || stored.refreshToken,
      tokenExpiresAt: Date.now() + (Number(tokenData.expires_in || 3600) * 1000),
      channelId: channel.id,
      channelName: channel.snippet?.title || 'YouTube',
      channelHandle: channel.snippet?.customUrl || null,
      service: 'youtube-data-api-v3',
    };

    await query(
      `INSERT INTO connected_platforms (user_id, platform, credentials, is_active, connected_at)
       VALUES ($1, 'youtube', $2::jsonb, true, NOW())
       ON CONFLICT (user_id, platform)
       DO UPDATE SET credentials = EXCLUDED.credentials, is_active = true, connected_at = NOW()`,
      [stateData.userId, JSON.stringify(credentials)]
    );

    cookieStore.delete('yt_oauth_state');
    return NextResponse.redirect(new URL('/dashboard/platforms?success=YouTube+connected', request.url));
  } catch (error) {
    console.error('YouTube OAuth callback error:', error);
    return NextResponse.redirect(
      new URL(`/dashboard/platforms?error=${encodeURIComponent(error.message || 'YouTube OAuth failed')}`, request.url)
    );
  }
}
