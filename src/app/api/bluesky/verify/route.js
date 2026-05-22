import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabaseServer';

export async function GET() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  // 1. Fetch credentials from Database
  const { data: record, error: dbError } = await supabase
    .from('connected_platforms')
    .select('credentials, is_active, connected_at')
    .eq('user_id', user.id)
    .eq('platform', 'bluesky')
    .single();

  if (dbError || !record) {
    return NextResponse.json({ error: 'No Bluesky connection record found', dbError }, { status: 404 });
  }

  const { identifier, password, session } = record.credentials || {};

  const summary = {
    identifier: identifier || 'MISSING',
    hasPassword: !!password,
    hasSession: !!session,
    is_active: record.is_active,
    connected_at: record.connected_at,
  };

  let testResult = null;

  if (identifier && password) {
    try {
      // Test by refreshing session or doing a simple call to getSession
      let accessJwt = session?.accessJwt;
      let works = false;

      if (accessJwt) {
        const getSessionRes = await fetch('https://bsky.social/xrpc/com.atproto.server.getSession', {
          headers: { Authorization: `Bearer ${accessJwt}` }
        });
        if (getSessionRes.ok) {
          works = true;
          const body = await getSessionRes.json();
          testResult = { ok: true, status: getSessionRes.status, message: 'Cached session is active', handle: body.handle };
        }
      }

      // If cached session failed or doesn't exist, verify by logging in again
      if (!works) {
        const loginRes = await fetch('https://bsky.social/xrpc/com.atproto.server.createSession', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ identifier, password }),
        });

        if (loginRes.ok) {
          const body = await loginRes.json();
          testResult = { ok: true, status: loginRes.status, message: 'App password verified (new session generated)', handle: body.handle };
        } else {
          const body = await loginRes.json().catch(() => ({}));
          testResult = { ok: false, status: loginRes.status, error: body.message ?? 'Authentication failed.' };
        }
      }
    } catch (err) {
      testResult = { ok: false, error: err.message };
    }
  } else {
    testResult = { skipped: 'Credentials missing' };
  }

  return NextResponse.json({
    storedCredentials: summary,
    blueskyApiTest: testResult,
  });
}
