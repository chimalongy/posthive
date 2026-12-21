import { timingSafeEqual } from 'node:crypto';
import { query } from '@/lib/db';

export const runtime = 'nodejs';

const BATCH_SIZE = 100;

function isAuthorized(request, secret) {
  const authorization = request.headers.get('authorization') || '';
  const supplied = authorization.startsWith('Bearer ')
    ? authorization.slice('Bearer '.length)
    : '';
  const suppliedBuffer = Buffer.from(supplied);
  const expectedBuffer = Buffer.from(secret);

  return (
    suppliedBuffer.length === expectedBuffer.length &&
    timingSafeEqual(suppliedBuffer, expectedBuffer)
  );
}

export async function POST(request) {
  const secret = process.env.CLOUDFLARE_DISPATCHER_SECRET;
  if (!secret || Buffer.byteLength(secret) < 32) {
    return Response.json(
      { error: 'Cloudflare dispatcher authentication must use a secret of at least 32 bytes.' },
      { status: 503 }
    );
  }
  if (!isAuthorized(request, secret)) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (process.env.CLOUDFLARE_SCHEDULE_DISPATCH_ENABLED !== 'true') {
    return Response.json(
      { error: 'Cloudflare schedule dispatching is disabled.' },
      { status: 503 }
    );
  }

  try {
    const {
      qstashClient,
      getScheduledPostCallbackUrl,
      QSTASH_FREE_DISPATCH_WINDOW_MS,
    } = await import('@/lib/qstash');
    const callbackUrl = getScheduledPostCallbackUrl();
    const cutoff = new Date(Date.now() + QSTASH_FREE_DISPATCH_WINDOW_MS);
    let cursorScheduledAt = null;
    let cursorId = null;
    let scanned = 0;
    let queued = 0;
    let failed = 0;
    let skipped = 0;

    while (true) {
      const { rows } = await query(
        `SELECT id, user_id, scheduled_at
           FROM posts
          WHERE status = 'scheduled'
            AND qstash_message_id IS NULL
            AND scheduled_at IS NOT NULL
            AND scheduled_at <= $1
            AND (
              $2::timestamptz IS NULL
              OR (scheduled_at, id) > ($2::timestamptz, $3::uuid)
            )
          ORDER BY scheduled_at, id
          LIMIT $4`,
        [cutoff, cursorScheduledAt, cursorId, BATCH_SIZE]
      );

      if (rows.length === 0) break;

      for (const post of rows) {
        cursorScheduledAt = post.scheduled_at;
        cursorId = post.id;
        scanned += 1;

        try {
          const scheduledAt = new Date(post.scheduled_at).getTime();
          const qstashResult = await qstashClient.publishJSON({
            url: callbackUrl,
            body: { postId: post.id, userId: post.user_id },
            ...(scheduledAt > Date.now()
              ? { notBefore: Math.floor(scheduledAt / 1000) }
              : {}),
            deduplicationId: `posthive-scheduled-${post.id}`,
          });
          if (!qstashResult.messageId) {
            throw new Error('QStash publish response did not include a message ID.');
          }
          const updateResult = await query(
            `UPDATE posts
                SET qstash_message_id = $1,
                    results = jsonb_set(
                      COALESCE(results, '{}'::jsonb),
                      '{qstashDispatchPending}',
                      'false'::jsonb,
                      true
                    )
              WHERE id = $2
                AND status = 'scheduled'
                AND qstash_message_id IS NULL
              RETURNING id`,
            [qstashResult.messageId, post.id]
          );

          if (updateResult.rows.length) {
            queued += 1;
          } else {
            skipped += 1;
          }
        } catch (error) {
          failed += 1;
          console.error(`[schedule-dispatcher] Failed to queue post ${post.id}:`, error);
        }
      }
    }

    const response = { success: failed === 0, scanned, queued, failed, skipped };
    return Response.json(response, { status: failed ? 502 : 200 });
  } catch (error) {
    console.error('[schedule-dispatcher] Dispatch request failed:', error);
    return Response.json(
      { error: error.message || 'Scheduled post dispatch failed.' },
      { status: 500 }
    );
  }
}
