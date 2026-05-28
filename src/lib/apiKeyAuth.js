import { query } from '@/lib/db';
import crypto from 'crypto';

/**
 * Authenticate a request using Bearer token or x-api-key header.
 * @returns {{ userId: string, keyId: string, keyName: string, keyPrefix: string } | { error: string, status: number }}
 */
export async function authenticateApiKey(request, { updateLastUsed = true } = {}) {
  const authHeader = request.headers.get('authorization') || '';
  let apiKey = '';

  if (authHeader.startsWith('Bearer ')) {
    apiKey = authHeader.substring(7).trim();
  } else {
    apiKey = request.headers.get('x-api-key') || '';
  }

  if (!apiKey) {
    return { error: 'Unauthorized: Missing API Key', status: 401 };
  }

  const keyHash = crypto.createHash('sha256').update(apiKey).digest('hex');

  const keyRes = await query(
    'SELECT id, user_id, name, key_prefix FROM api_keys WHERE key_hash = $1',
    [keyHash]
  );

  if (keyRes.rows.length === 0) {
    return { error: 'Unauthorized: Invalid API Key', status: 401 };
  }

  const dbKey = keyRes.rows[0];

  if (updateLastUsed) {
    await query('UPDATE api_keys SET last_used = NOW() WHERE id = $1', [dbKey.id]);
  }

  return {
    userId: dbKey.user_id,
    keyId: dbKey.id,
    keyName: dbKey.name,
    keyPrefix: dbKey.key_prefix,
  };
}

export function apiJsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}
