import { NextResponse } from 'next/server';
import { createClient as createUserClient } from '@/lib/supabaseServer';
import { createClient as createServiceClient } from '@supabase/supabase-js';

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get('code');
  const state = searchParams.get('state'); // State contains normalized instance URL
  const errorParam = searchParams.get('error');
  const errorDescription = searchParams.get('error_description');

  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000').replace(/\/$/, '');

  if (errorParam || errorDescription) {
    return NextResponse.redirect(
      `${appUrl}/dashboard/platforms?error=${encodeURIComponent(errorDescription || errorParam || 'Mastodon authorization failed')}`
    );
  }

  if (!code || !state) {
    return NextResponse.redirect(
      `${appUrl}/dashboard/platforms?error=Missing+authorization+code+or+instance+state`
    );
  }

  try {
    // 1. Authenticate user
    const supabaseUser = await createUserClient();
    const { data: { user } } = await supabaseUser.auth.getUser();

    if (!user) {
      throw new Error('User is not authenticated');
    }

    // 2. Fetch the client credentials stored in Supabase
    const supabase = createServiceClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL,
      process.env.SUPABASE_SERVICE_ROLE_KEY
    );

    const { data: record, error: fetchError } = await supabase
      .from('connected_platforms')
      .select('id, credentials')
      .eq('user_id', user.id)
      .eq('platform', 'mastodon')
      .single();

    if (fetchError || !record) {
      throw new Error('Mastodon connection record not found in database');
    }

    const { clientId, clientSecret, instanceUrl } = record.credentials || {};

    if (!clientId || !clientSecret || !instanceUrl) {
      throw new Error('Stored client credentials or instance URL are missing');
    }

    // Double check that state matches instanceUrl (or just use instanceUrl)
    const targetInstanceUrl = state.replace(/\/$/, '');

    // 3. Exchange authorization code for access token
    const redirectUri = `${appUrl}/api/mastodon/callback`;

    const tokenRes = await fetch(`${targetInstanceUrl}/oauth/token`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
        code: code,
      }),
    });

    if (!tokenRes.ok) {
      const errText = await tokenRes.text();
      throw new Error(`Failed to exchange token with Mastodon: ${errText}`);
    }

    const tokenData = await tokenRes.json();
    const accessToken = tokenData.access_token;

    if (!accessToken) {
      throw new Error('Mastodon did not return an access token');
    }

    // 4. Verify credentials to get username and info
    const verifyRes = await fetch(`${targetInstanceUrl}/api/v1/accounts/verify_credentials`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });

    if (!verifyRes.ok) {
      const errText = await verifyRes.text();
      throw new Error(`Failed to verify Mastodon credentials: ${errText}`);
    }

    const accountData = await verifyRes.json();
    const username = accountData.username;
    const displayName = accountData.display_name || accountData.username;

    // 5. Update connection record
    const updatedCredentials = {
      ...record.credentials,
      accessToken,
      username,
      displayName,
    };

    const { error: updateError } = await supabase
      .from('connected_platforms')
      .update({
        credentials: updatedCredentials,
        is_active: true,
        connected_at: new Date().toISOString(),
      })
      .eq('id', record.id);

    if (updateError) {
      throw new Error(`Failed to save Mastodon connection: ${updateError.message}`);
    }

    return NextResponse.redirect(
      `${appUrl}/dashboard/platforms?success=Mastodon+connected+successfully`
    );

  } catch (err) {
    console.error('[Mastodon Callback] Error:', err);
    return NextResponse.redirect(
      `${appUrl}/dashboard/platforms?error=${encodeURIComponent(err.message)}`
    );
  }
}
