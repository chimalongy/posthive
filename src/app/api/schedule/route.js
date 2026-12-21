import { query } from '@/lib/db';
import { getSessionUser } from '@/lib/auth';
import { authenticateApiKey } from '@/lib/apiKeyAuth';

function removeUpdatedTokens(value) {
  if (Array.isArray(value)) {
    return value.map(removeUpdatedTokens);
  }
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([key]) => key !== 'updatedTokens')
        .map(([key, nestedValue]) => [key, removeUpdatedTokens(nestedValue)])
    );
  }
  return value;
}

/**
 * GET /api/schedule
 * Returns scheduled post statuses for the dashboard session or API key owner.
 */
export async function GET(request) {
  try {
    let userId;
    if (request.headers.get('authorization') || request.headers.get('x-api-key')) {
      const auth = await authenticateApiKey(request);
      if (auth.error) {
        return Response.json({ error: auth.error }, { status: auth.status });
      }
      userId = auth.userId;
    } else {
      const user = await getSessionUser();
      if (!user) {
        return Response.json({ error: 'Unauthorized' }, { status: 401 });
      }
      userId = user.id;
    }

    const postId = new URL(request.url).searchParams.get('postId');
    if (postId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(postId)) {
      return Response.json({ error: 'Invalid postId. Expected a UUID.' }, { status: 400 });
    }

    const postIdFilter = postId ? 'AND p.id = $2' : '';
    const res = await query(
      `SELECT p.id, p.caption, p.platforms, p.status, p.scheduled_at,
              p.qstash_message_id, p.created_at, p.results,
              m.public_url AS media_url, m.file_type AS media_type
       FROM posts p
       LEFT JOIN media_uploads m ON m.id = p.media_id
       WHERE p.user_id = $1
         AND p.scheduled_at IS NOT NULL
         AND p.status IN ('scheduled', 'processing', 'cancelled', 'posted', 'failed', 'partial')
         ${postIdFilter}
       ORDER BY p.scheduled_at ASC`,
      postId ? [userId, postId] : [userId]
    );
    if (postId && res.rows.length === 0) {
      return Response.json({ error: 'Scheduled post not found' }, { status: 404 });
    }

    const posts = res.rows.map((post) => ({
      ...post,
      results: removeUpdatedTokens(post.results),
    }));

    return Response.json({ posts });
  } catch (err) {
    console.error('GET /api/schedule error:', err);
    return Response.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
