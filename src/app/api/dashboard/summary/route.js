import { query } from '@/lib/db';
import { getSessionUser } from '@/lib/auth';

export async function GET() {
  try {
    const user = await getSessionUser();
    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const userId = user.id;

    const [profileRes, platformsRes, uploadsRes, postsRes, totalPostsRes] = await Promise.all([
      query('SELECT full_name FROM profiles WHERE id = $1', [userId]),
      query('SELECT COUNT(*)::int as count FROM connected_platforms WHERE user_id = $1 AND is_active = TRUE', [userId]),
      query('SELECT COUNT(*)::int as count FROM media_uploads WHERE user_id = $1', [userId]),
      query(
        `SELECT p.*, m.file_type, m.public_url 
         FROM posts p 
         LEFT JOIN media_uploads m ON p.media_id = m.id 
         WHERE p.user_id = $1 
         ORDER BY p.created_at DESC 
         LIMIT 5`,
        [userId]
      ),
      query('SELECT COUNT(*)::int as count FROM posts WHERE user_id = $1', [userId]),
    ]);

    const profile = profileRes.rows[0] || null;
    const platformCount = platformsRes.rows[0]?.count || 0;
    const uploadCount = uploadsRes.rows[0]?.count || 0;
    const postCount = totalPostsRes.rows[0]?.count || 0;

    const posts = postsRes.rows.map((row) => ({
      id: row.id,
      caption: row.caption,
      platforms: row.platforms,
      status: row.status,
      results: row.results,
      created_at: row.created_at,
      media_uploads: row.media_id ? {
        file_type: row.file_type,
        public_url: row.public_url
      } : null
    }));

    return Response.json({
      profile,
      platformCount,
      uploadCount,
      postCount,
      posts,
    });

  } catch (err) {
    console.error('Dashboard Summary API Error:', err);
    return Response.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
