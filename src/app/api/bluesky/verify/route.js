import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { query } from '@/lib/db';

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  // 1. Fetch credentials from Database using Neon
  const dbRes = await query(
    "SELECT credentials, is_active, connected_at FROM connected_platforms WHERE user_id = $1 AND platform = 'bluesky'",
    [user.id]
  );
  
  const record = dbRes.rows[0];

  if (!record) {
    return NextResponse.json({ error: 'No Bluesky connection record found' }, { status: 404 });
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
