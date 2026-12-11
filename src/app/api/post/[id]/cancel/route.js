import { query } from '@/lib/db';
import { getSessionUser } from '@/lib/auth';
import { qstashClient } from '@/lib/qstash';
import { deleteAnaellaPost } from '@/lib/anaella';

/**
 * DELETE /api/post/[id]/cancel
 *
 * Cancels a scheduled post:
 *  1. Verifies the post belongs to the current user and is still scheduled
 *  2. Tells QStash to cancel the message
 *  3. Updates the post status to 'cancelled' in the DB
 */
export async function DELETE(request, { params }) {
  const user = await getSessionUser();
  if (!user) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await params;

  if (!id) {
    return Response.json({ error: 'Missing post ID' }, { status: 400 });
  }

  try {
    // 1. Fetch the post — verify ownership and schedulable status
    const postRes = await query(
      'SELECT id, status, qstash_message_id, results FROM posts WHERE id = $1 AND user_id = $2',
      [id, user.id]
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

    // 2b. Cancel the scheduled post in Anaella if it was scheduled natively for YouTube
    const anaellaPostId = post.results?.youtube?.anaellaPostId;
    if (anaellaPostId) {
      try {
        const ytRes = await query(
          "SELECT credentials FROM connected_platforms WHERE user_id = $1 AND platform = 'youtube'",
          [user.id]
        );
        const anaellaApiKey = ytRes.rows[0]?.credentials?.anaellaApiKey;
        if (anaellaApiKey) {
          await deleteAnaellaPost(anaellaApiKey, anaellaPostId);
          console.log(`[cancel] Anaella post ${anaellaPostId} cancelled for post ${id}`);
        }
      } catch (aErr) {
        console.warn(`[cancel] Anaella cancel warning for post ${anaellaPostId}:`, aErr.message);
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
