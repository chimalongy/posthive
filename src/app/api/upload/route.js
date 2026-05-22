import { query } from '@/lib/db';
import { getSessionUser } from '@/lib/auth';
import { deleteFromR2 } from '@/lib/storage';

export async function GET() {
  try {
    const user = await getSessionUser();
    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { rows } = await query(
      'SELECT * FROM media_uploads WHERE user_id = $1 ORDER BY created_at DESC',
      [user.id]
    );

    return Response.json({ media: rows || [] });
  } catch (err) {
    console.error('Fetch Media Error:', err);
    return Response.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { fileName, fileType, bucketPath, publicUrl } = await request.json();

    if (!fileName || !fileType || !bucketPath || !publicUrl) {
      return Response.json({ error: 'Missing required metadata fields' }, { status: 400 });
    }

    // Persist metadata in Neon Database
    const dbRes = await query(
      `INSERT INTO media_uploads (user_id, file_name, file_type, bucket_path, public_url)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [user.id, fileName, fileType, bucketPath, publicUrl]
      );

    return Response.json(dbRes.rows[0]);

  } catch (err) {
    console.error('Database Persistence Error:', err);
    return Response.json({ error: err.message || 'Failed to save file metadata' }, { status: 500 });
  }
}

export async function DELETE(request) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { ids } = await request.json();
    if (!ids || !Array.isArray(ids) || ids.length === 0) {
      return Response.json({ error: 'No IDs provided' }, { status: 400 });
    }

    // 1. Fetch file storage paths from DB to delete from R2
    const filesRes = await query(
      'SELECT bucket_path FROM media_uploads WHERE id = ANY($1) AND user_id = $2',
      [ids, user.id]
    );

    const pathsToDelete = filesRes.rows.map((f) => f.bucket_path);

    // 2. Delete from Cloudflare R2
    if (pathsToDelete.length > 0) {
      await deleteFromR2(pathsToDelete);
    }

    // 3. Delete DB rows
    await query(
      'DELETE FROM media_uploads WHERE id = ANY($1) AND user_id = $2',
      [ids, user.id]
    );

    return Response.json({ success: true });

  } catch (err) {
    console.error('File Deletion Error:', err);
    return Response.json({ error: err.message || 'Deletion failed' }, { status: 500 });
  }
}
