/**
 * POST /api/post-scheduled
 *
 * Called by QStash when a scheduled post's time arrives.
 * Signature is verified at runtime so this module is safe to build
 * even when QSTASH signing keys are not yet set.
 */
import { query } from '@/lib/db';
import { postToFacebook } from '@/lib/platformPosters/facebook';
import { postToInstagram } from '@/lib/platformPosters/instagram';
import { postToTwitter } from '@/lib/platformPosters/twitter';
import { postToYouTube } from '@/lib/platformPosters/youtube';
import { postToTikTok } from '@/lib/platformPosters/tiktok';
import { postToBluesky } from '@/lib/platformPosters/bluesky';
import { postToMastodon } from '@/lib/platformPosters/mastodon';


/**
 * Core handler — runs the posting pipeline.
 * Called by the exported POST wrapper after QStash signature verification.
 */
async function handler(req) {
  let postId, userId;

  try {
    const body = await req.json();
    postId = body.postId;
    userId = body.userId;
  } catch {
    return Response.json({ error: 'Invalid request body' }, { status: 400 });
  }

  if (!postId || !userId) {
    return Response.json({ error: 'Missing postId or userId' }, { status: 400 });
  }

  // 1. Load the post record — confirm it still exists and is scheduled
  const postRes = await query(
    'SELECT * FROM posts WHERE id = $1 AND user_id = $2',
    [postId, userId]
  );

  const post = postRes.rows[0];

  if (!post) {
    console.warn(`[post-scheduled] Post ${postId} not found for user ${userId}`);
    // Acknowledge to QStash so it doesn't retry (the post was deleted)
    return Response.json({ skipped: true, reason: 'Post not found' });
  }

  if (post.status !== 'scheduled') {
    console.warn(`[post-scheduled] Post ${postId} has status "${post.status}", skipping.`);
    return Response.json({ skipped: true, reason: `Status is already "${post.status}"` });
  }

  // Atomically claim the post so concurrent QStash deliveries cannot double-post
  const claimRes = await query(
    "UPDATE posts SET status = 'processing' WHERE id = $1 AND user_id = $2 AND status = 'scheduled' RETURNING id",
    [postId, userId]
  );
  if (claimRes.rows.length === 0) {
    console.warn(`[post-scheduled] Post ${postId} already claimed or processed, skipping.`);
    return Response.json({ skipped: true, reason: 'Already claimed by another worker' });
  }

  // 2. Extract scheduling metadata (set by /api/publish when scheduling via API key)
  // This carries YouTube-specific params and pre-resolved media info.
  const scheduledMeta = post.results?._scheduled_meta || null;

  // 3. Load media details — prefer _scheduled_meta.mediaUrl (external API posts)
  //    then fall back to the media_uploads table (dashboard posts)
  let mediaUrl = scheduledMeta?.mediaUrl || null;
  let isVideo = scheduledMeta?.isVideo ?? false;
  let mediaType = scheduledMeta?.mediaType || 'image/jpeg';

  if (!mediaUrl && post.media_id) {
    const mediaRes = await query(
      'SELECT public_url, file_type FROM media_uploads WHERE id = $1',
      [post.media_id]
    );
    const media = mediaRes.rows[0];
    if (media) {
      mediaUrl = media.public_url;
      mediaType = media.file_type;
      isVideo = mediaType?.startsWith('video/');
    }
  }

  // 4. Load user's connected platforms
  const platformsRes = await query(
    'SELECT * FROM connected_platforms WHERE user_id = $1 AND is_active = TRUE',
    [userId]
  );
  const connectedPlatforms = platformsRes.rows || [];

  // 5. Run posting pipeline for each selected platform
  const results = [];

  for (const platformName of post.platforms) {
    const platformRecord = connectedPlatforms.find((p) => p.platform === platformName);

    if (!platformRecord) {
      results.push({ platform: platformName, success: false, error: 'Platform not connected or inactive.' });
      continue;
    }

    const creds = platformRecord.credentials;
    let result;

    try {
      switch (platformName) {
        case 'facebook':
          result = await postToFacebook(creds, mediaUrl, post.caption, isVideo, mediaType);
          break;
        case 'instagram':
          result = await postToInstagram(creds, mediaUrl, post.caption, isVideo, mediaType);
          break;
        case 'twitter':
          result = await postToTwitter(creds, mediaUrl, post.caption, isVideo);
          break;
        case 'youtube': {
          // Use YouTube-specific params from _scheduled_meta if available
          const ytTitle = scheduledMeta?.youtubeTitle || post.caption;
          const ytDesc = scheduledMeta?.youtubeDescription || post.caption || null;
          const ytThumb = scheduledMeta?.youtubeThumbnailUrl || null;
          result = await postToYouTube(creds, mediaUrl, ytTitle, ytDesc, ytThumb, {
            privacyStatus: scheduledMeta?.uploadAsPrivate
              ? 'private'
              : (scheduledMeta?.privacyStatus || 'public'),
            tags: scheduledMeta?.tags || null,
            categoryId: scheduledMeta?.categoryId || null,
            ...(typeof scheduledMeta?.madeForKids === 'boolean'
              ? { madeForKids: scheduledMeta.madeForKids }
              : {}),
            ...(typeof scheduledMeta?.aiGenerated === 'boolean'
              ? { aiGenerated: scheduledMeta.aiGenerated }
              : {}),
            ...(scheduledMeta?.videoLanguage
              ? { videoLanguage: scheduledMeta.videoLanguage }
              : {}),
            ...(scheduledMeta?.audioLanguage
              ? { audioLanguage: scheduledMeta.audioLanguage }
              : {}),
            ...(typeof scheduledMeta?.notifySubscribers === 'boolean'
              ? { notifySubscribers: scheduledMeta.notifySubscribers }
              : {}),
            ...(scheduledMeta?.recordingDetails
              ? { recordingDetails: scheduledMeta.recordingDetails }
              : {}),
          });
          break;
        }
        case 'tiktok':
          result = await postToTikTok(creds, mediaUrl, post.caption, mediaType, {
            tags: scheduledMeta?.tags || null,
          });
          break;
        case 'bluesky':
          result = await postToBluesky(creds, mediaUrl, post.caption, isVideo, mediaType);
          break;
        case 'mastodon':
          result = await postToMastodon(creds, mediaUrl, post.caption, isVideo, mediaType);
          break;
        default:
          results.push({ platform: platformName, success: false, error: `Unsupported platform: ${platformName}` });
          continue;
      }

      const { updatedTokens, ...publicResult } = result;
      results.push({ ...publicResult, platform: platformName });

      // Persist refreshed tokens if platform updated them
      if (updatedTokens) {
        const updated = { ...creds, ...updatedTokens };
        await query(
          'UPDATE connected_platforms SET credentials = $1 WHERE id = $2',
          [JSON.stringify(updated), platformRecord.id]
        );
      }
    } catch (err) {
      console.error(`[post-scheduled] Error posting to ${platformName}:`, err);
      results.push({ platform: platformName, success: false, error: err.message || 'Unexpected error' });
    }
  }

  // 6. Determine final post status
  const allSucceeded = results.every((r) => r.success);
  const allFailed = results.every((r) => !r.success);
  const postStatus = allSucceeded ? 'posted' : allFailed ? 'failed' : 'partial';

  const resultsMap = {};
  results.forEach((r) => { resultsMap[r.platform] = r; });

  // Keep the submitted payload available for post details after delivery completes.
  const finalResults = {
    ...(scheduledMeta ? { _scheduled_meta: scheduledMeta } : {}),
    ...resultsMap,
  };

  await query(
    `UPDATE posts
     SET status = $1, results = $2, qstash_message_id = NULL
     WHERE id = $3`,
    [postStatus, JSON.stringify(finalResults), postId]
  );

  console.log(`[post-scheduled] Post ${postId} finished with status "${postStatus}"`);

  return Response.json({ success: true, postId, status: postStatus, results });
}

/**
 * Exported POST handler.
 * Lazily imports verifySignatureAppRouter at request time so the module
 * does not crash during `next build` when signing keys are not yet set.
 */
export async function POST(req) {
  const { verifySignatureAppRouter } = await import('@upstash/qstash/nextjs');
  return verifySignatureAppRouter(handler)(req);
}
