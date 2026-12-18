import { query } from '@/lib/db';
import { getSessionUser } from '@/lib/auth';

/**
 * GET /api/schedule
 * Returns all scheduled (and recently cancelled) posts for the calendar view.
 */
export async function GET() {
  try {
    const user = await getSessionUser();
    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const res = await query(
      `SELECT p.id, p.caption, p.platforms, p.status, p.scheduled_at,
              p.qstash_message_id, p.created_at, p.results,
              m.public_url AS media_url, m.file_type AS media_type
       FROM posts p
       LEFT JOIN media_uploads m ON m.id = p.media_id
       WHERE p.user_id = $1
         AND p.scheduled_at IS NOT NULL
         AND p.status IN ('scheduled', 'processing', 'cancelled', 'posted', 'failed', 'partial')
       ORDER BY p.scheduled_at ASC`,
      [user.id]
    );

    const posts = res.rows.map((post) => {
      const results = post.results && typeof post.results === 'object'
        ? Object.fromEntries(
            Object.entries(post.results).map(([key, value]) => [
              key,
              value && typeof value === 'object' && !Array.isArray(value)
                ? Object.fromEntries(
                    Object.entries(value).filter(([field]) => field !== 'updatedTokens')
                  )
                : value,
            ])
          )
        : post.results;

      return { ...post, results };
    });

    return Response.json({ posts });
  } catch (err) {
    console.error('GET /api/schedule error:', err);
    return Response.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
