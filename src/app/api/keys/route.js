import { query } from '@/lib/db';
import { getSessionUser } from '@/lib/auth';
import crypto from 'crypto';

// GET: List all API keys for the current authenticated user
export async function GET() {
  try {
    const user = await getSessionUser();
    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { rows } = await query(
      `SELECT id, name, key_prefix, created_at, last_used 
       FROM api_keys 
       WHERE user_id = $1 
       ORDER BY created_at DESC`,
      [user.id]
    );

    return Response.json({ keys: rows || [] });
  } catch (err) {
    console.error('List API Keys Error:', err);
    return Response.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

// POST: Create a new API key
export async function POST(request) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { name } = await request.json();
    if (!name || name.trim() === '') {
      return Response.json({ error: 'API Key name is required' }, { status: 400 });
    }

    // Generate random API key sequence
    const randomPart = crypto.randomBytes(24).toString('hex'); // 48 chars
    const rawKey = `ph_live_${randomPart}`;
    const keyPrefix = `ph_live_${randomPart.slice(0, 6)}`;
    const keyHash = crypto.createHash('sha256').update(rawKey).digest('hex');

    // Save hash and prefix in DB
    const res = await query(
      `INSERT INTO api_keys (user_id, name, key_hash, key_prefix)
       VALUES ($1, $2, $3, $4)
       RETURNING id, name, key_prefix, created_at`,
      [user.id, name.trim(), keyHash, keyPrefix]
    );

    // Return the raw key to the client (ONCE) along with record metadata
    return Response.json({
      key: res.rows[0],
      rawKey,
    });

  } catch (err) {
    console.error('Create API Key Error:', err);
    return Response.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

// DELETE: Revoke/delete an API key
export async function DELETE(request) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await request.json();
    if (!id) {
      return Response.json({ error: 'API Key ID is required' }, { status: 400 });
    }

    await query(
      `DELETE FROM api_keys 
       WHERE id = $1 AND user_id = $2`,
      [id, user.id]
    );

    return Response.json({ success: true });
  } catch (err) {
    console.error('Delete API Key Error:', err);
    return Response.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
