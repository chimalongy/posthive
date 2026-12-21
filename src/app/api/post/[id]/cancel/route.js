import { query } from '@/lib/db';
import { getSessionUser } from '@/lib/auth';
import { qstashClient } from '@/lib/qstash';
import { authenticateApiKey } from '@/lib/apiKeyAuth';

/**
 * DELETE /api/post/[id]/cancel
 *
 * Cancels a scheduled post:
 *  1. Verifies the post belongs to the current user and is still scheduled
 *  2. Tells QStash to cancel the message
 *  3. Updates the post status to 'cancelled' in the DB
 */
export async function DELETE(request, { params }) {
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

    const { id } = await params;
    if (!id) {
      return Response.json({ error: 'Missing post ID' }, { status: 400 });
    }

    // 1. Fetch the post — verify ownership and schedulable status
    const postRes = await query(
      'SELECT id, status, qstash_message_id, results FROM posts WHERE id = $1 AND user_id = $2',
      [id, userId]
    );

    const post = postRes.rows[0];

    if (!post) {
      return Response.json({ error: 'Post not found' }, { status: 404 });
    }

    if (post.status !== 'scheduled') {
      return Response.json(
        { error: `Cannot cancel a post with status "${post.status}". Only scheduled posts can be cancelled.` },
        { status: 400 }
      );
    }

    // 2. Cancel the QStash message if we have a message ID
    if (post.qstash_message_id) {
      try {
        await qstashClient.messages.cancel(post.qstash_message_id);
        console.log(`[cancel] QStash message ${post.qstash_message_id} cancelled for post ${id}`);
      } catch (qErr) {
        // If QStash says the message doesn't exist (already delivered / expired),
        // we still want to mark the post cancelled in our DB.
        console.warn(`[cancel] QStash cancel warning for message ${post.qstash_message_id}:`, qErr.message);
      }
    }

    // 3. Mark the post as cancelled in our DB
    await query(
      `UPDATE posts
       SET status = 'cancelled', qstash_message_id = NULL
       WHERE id = $1`,
      [id]
    );

    return Response.json({ success: true, message: 'Scheduled post has been cancelled.' });

  } catch (err) {
    console.error('[cancel] Error cancelling scheduled post:', err);
    return Response.json({ error: err.message || 'Internal Server Error' }, { status: 500 });
  }
}
