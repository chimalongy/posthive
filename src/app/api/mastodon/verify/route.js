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
    "SELECT credentials, is_active, connected_at FROM connected_platforms WHERE user_id = $1 AND platform = 'mastodon'",
    [user.id]
  );
  
  const record = dbRes.rows[0];

  if (!record) {
    return NextResponse.json({ error: 'No Mastodon connection record found' }, { status: 404 });
  }

  const { instanceUrl, accessToken, username } = record.credentials || {};

  const summary = {
    instanceUrl: instanceUrl || 'MISSING',
    username: username || 'not stored',
    hasToken: !!accessToken,
    is_active: record.is_active,
    connected_at: record.connected_at,
  };

  let testResult = null;

  if (instanceUrl && accessToken) {
    try {
      const verifyRes = await fetch(`${instanceUrl}/api/v1/accounts/verify_credentials`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });

      const body = await verifyRes.json();
      if (verifyRes.ok) {
        testResult = { ok: true, status: verifyRes.status, username: body.username, displayName: body.display_name };
      } else {
        testResult = { ok: false, status: verifyRes.status, error: body.error ?? 'Verification failed' };
      }
    } catch (err) {
      testResult = { ok: false, error: err.message };
    }
  } else {
    testResult = { skipped: 'Credentials missing' };
  }

  return NextResponse.json({
    storedCredentials: summary,
    mastodonApiTest: testResult,
  });
}
