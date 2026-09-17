import { postToFacebook } from '@/lib/platformPosters/facebook';
import { postToInstagram } from '@/lib/platformPosters/instagram';
import { postToTwitter } from '@/lib/platformPosters/twitter';
import { postToYouTube } from '@/lib/platformPosters/youtube';
import { postToTikTok } from '@/lib/platformPosters/tiktok';
import { postToBluesky } from '@/lib/platformPosters/bluesky';
import { postToMastodon } from '@/lib/platformPosters/mastodon';
import { query } from '@/lib/db';
import { authenticateApiKey, apiJsonResponse } from '@/lib/apiKeyAuth';

const supportedPlatforms = ['facebook', 'instagram', 'twitter', 'youtube', 'tiktok', 'bluesky', 'mastodon'];

/**
 * Resolve media type from a URL (HEAD request with extension fallback).
 */
async function resolveMediaType(mediaUrl) {
  let isVideo = false;
  let mediaType = 'image/jpeg';
  let fileName = 'api_upload';

  try {
    const urlObj = new URL(mediaUrl);
    const pathParts = urlObj.pathname.split('/');
    const lastPart = pathParts[pathParts.length - 1];
    if (lastPart && lastPart.includes('.')) fileName = lastPart;
  } catch {
    // ignore malformed URL
  }

  try {
    const headRes = await fetch(mediaUrl, { method: 'HEAD' });
    let contentType = headRes.headers.get('content-type');
    if (!contentType) {
      const getRes = await fetch(mediaUrl);
      contentType = getRes.headers.get('content-type');
    }
    if (contentType) {
      mediaType = contentType;
      isVideo = contentType.startsWith('video/');
    }
  } catch (err) {
    console.warn('[Publish API] HEAD check failed, using URL extension fallbacks:', err.message);
    const lowerUrl = mediaUrl.toLowerCase();
    if (lowerUrl.includes('.mp4') || lowerUrl.includes('.mov') || lowerUrl.includes('.avi') || lowerUrl.includes('.webm')) {
      isVideo = true;
      mediaType = 'video/mp4';
    } else if (lowerUrl.includes('.png')) {
      mediaType = 'image/png';
    } else if (lowerUrl.includes('.gif')) {
      mediaType = 'image/gif';
    } else if (lowerUrl.includes('.webp')) {
      mediaType = 'image/webp';
    }
  }

  return { isVideo, mediaType, fileName };
}

export async function POST(req) {
  try {
    // 1. Authenticate via API key
    const auth = await authenticateApiKey(req);
    if (auth.error) {
      return apiJsonResponse({ error: auth.error }, auth.status);
    }
    const userId = auth.userId;

    // 2. Parse body
    const body = await req.json();
    const { platform, scheduled_at } = body;

    if (!platform || typeof platform !== 'string') {
      return apiJsonResponse({ error: 'Missing or invalid "platform" string parameter' }, 400);
    }

    const targetPlatform = platform.toLowerCase();
    if (!supportedPlatforms.includes(targetPlatform)) {
      return apiJsonResponse(
        { error: `Unsupported platform: "${platform}". Must be one of: ${supportedPlatforms.join(', ')}` },
        400
      );
    }

    const mediaUrl = body.mediaUrl || body.media_url;
    const caption = body.caption;

    // YouTube-specific params
    let youtubeTitle = '';
    let youtubeDescription = '';
    let youtubeThumbnailUrl = null;

    if (targetPlatform === 'youtube') {
      youtubeTitle = body.post_title || body.postTitle;
      youtubeDescription = body.description;
      youtubeThumbnailUrl = body.thumbnail_url || body.thumbnailUrl || null;

      if (!youtubeTitle || !mediaUrl || !youtubeDescription) {
        return apiJsonResponse(
          { error: 'For YouTube posting, you must provide: post_title, media_url, and description. thumbnail_url is optional.' },
          400
        );
      }
    }

    // 3. Resolve media type
    let isVideo = false;
    let mediaType = 'image/jpeg';
    let fileName = 'api_upload';

    if (mediaUrl) {
      ({ isVideo, mediaType, fileName } = await resolveMediaType(mediaUrl));
    }

    // 4. Verify the platform is connected
    const platformRes = await query(
      'SELECT * FROM connected_platforms WHERE user_id = $1 AND platform = $2 AND is_active = TRUE',
      [userId, targetPlatform]
    );

    if (platformRes.rows.length === 0) {
      return apiJsonResponse(
        { error: `Platform "${targetPlatform}" is not connected or is inactive for this account.` },
        400
      );
    }

    // ── Scheduling path ────────────────────────────────────────────────────────
    if (scheduled_at) {
      const scheduleDate = new Date(scheduled_at);
      if (isNaN(scheduleDate.getTime())) {
        return apiJsonResponse({ error: 'Invalid scheduled_at value. Use an ISO 8601 date string.' }, 400);
      }

      const minFuture = new Date(Date.now() + 2 * 60 * 1000);
      if (scheduleDate < minFuture) {
        return apiJsonResponse(
          { error: 'scheduled_at must be at least 2 minutes in the future.' },
          400
        );
      }

      // Save media reference to DB first
      let mediaId = null;
      if (mediaUrl) {
        const mediaDbRes = await query(
          `INSERT INTO media_uploads (user_id, file_name, file_type, bucket_path, public_url)
           VALUES ($1, $2, $3, $4, $5)
           RETURNING id`,
          [userId, fileName, mediaType, 'external_api', mediaUrl]
        );
        mediaId = mediaDbRes.rows[0].id;
      }

      // Store scheduling metadata in results so the webhook can reconstruct the call
      // (important for YouTube which needs title/description/thumbnail)
      const scheduledMeta = {
        _scheduled_meta: {
          mediaUrl,
          isVideo,
          mediaType,
          ...(targetPlatform === 'youtube' && {
            youtubeTitle,
            youtubeDescription,
            youtubeThumbnailUrl,
          }),
        },
      };

      // ── Option: YouTube Native Scheduling for External API ──
      if (targetPlatform === 'youtube' && (body.youtube_schedule_type === 'youtube_native' || body.youtube_schedule === 'native')) {
        const platformRecord = platformRes.rows[0];
        const creds = platformRecord.credentials;

        const ytResult = await postToYouTube(
          creds,
          mediaUrl,
          youtubeTitle,
          youtubeDescription,
          youtubeThumbnailUrl,
          { publishAt: scheduleDate, privacyStatus: 'private' }
        );

        if (!ytResult.success) {
          return apiJsonResponse(
            { error: `YouTube Native Scheduling failed: ${ytResult.error}` },
            500
          );
        }

        if (ytResult.updatedTokens) {
          const updated = { ...creds, ...ytResult.updatedTokens };
          await query(
            'UPDATE connected_platforms SET credentials = $1 WHERE id = $2',
            [JSON.stringify(updated), platformRecord.id]
          );
        }

        const initialResults = {
          youtube: {
            ...ytResult,
            platform: 'youtube',
            scheduledOnYouTube: true,
          },
        };

        const postRes = await query(
          `INSERT INTO posts (user_id, media_id, caption, platforms, status, scheduled_at, results)
           VALUES ($1, $2, $3, $4, 'scheduled', $5, $6::jsonb)
           RETURNING id`,
          [userId, mediaId, youtubeTitle, ['youtube'], scheduleDate, JSON.stringify(initialResults)]
        );

        return apiJsonResponse({
          scheduled: true,
          youtubeNative: true,
          postId: postRes.rows[0].id,
          youtubeVideoId: ytResult.postId,
          platform: 'youtube',
          scheduledAt: scheduleDate.toISOString(),
        });
      }

      // Insert post record as 'scheduled'
      const postCaption = targetPlatform === 'youtube' ? youtubeTitle : (caption || '');
      const postRes = await query(
        `INSERT INTO posts (user_id, media_id, caption, platforms, status, scheduled_at, results)
         VALUES ($1, $2, $3, $4, 'scheduled', $5, $6::jsonb)
         RETURNING id`,
        [userId, mediaId, postCaption, [targetPlatform], scheduleDate, JSON.stringify(scheduledMeta)]
      );
      const postId = postRes.rows[0].id;

      // Enqueue to QStash
      const { qstashClient } = await import('@/lib/qstash');
      const appUrl = (process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000').replace(/\/$/, '');

      const qstashRes = await qstashClient.publishJSON({
        url: `${appUrl}/api/post-scheduled`,
        body: { postId, userId },
        notBefore: Math.floor(scheduleDate.getTime() / 1000),
      });

      // Save the QStash message ID for future cancellation
      await query(
        'UPDATE posts SET qstash_message_id = $1 WHERE id = $2',
        [qstashRes.messageId, postId]
      );

      return apiJsonResponse({
        scheduled: true,
        postId,
        platform: targetPlatform,
        scheduledAt: scheduleDate.toISOString(),
        messageId: qstashRes.messageId,
      });
    }

    // ── Immediate posting path (unchanged) ────────────────────────────────────

    const platformRecord = platformRes.rows[0];
    const creds = platformRecord.credentials;
    let result;

    switch (targetPlatform) {
      case 'facebook':
        result = await postToFacebook(creds, mediaUrl, caption, isVideo, mediaType);
        break;
      case 'instagram':
        result = await postToInstagram(creds, mediaUrl, caption, isVideo, mediaType);
        break;
      case 'twitter':
        result = await postToTwitter(creds, mediaUrl, caption, isVideo);
        break;
      case 'youtube':
        result = await postToYouTube(creds, mediaUrl, youtubeTitle, youtubeDescription, youtubeThumbnailUrl);
        break;
      case 'tiktok':
        result = await postToTikTok(creds, mediaUrl, caption, mediaType);
        break;
      case 'bluesky':
        result = await postToBluesky(creds, mediaUrl, caption, isVideo, mediaType);
        break;
      case 'mastodon':
        result = await postToMastodon(creds, mediaUrl, caption, isVideo, mediaType);
        break;
      default:
        return apiJsonResponse({ error: `Unsupported platform: ${targetPlatform}` }, 400);
    }

    // Persist refreshed OAuth tokens
    if (result.updatedTokens) {
      const updated = { ...creds, ...result.updatedTokens };
      await query(
        'UPDATE connected_platforms SET credentials = $1 WHERE id = $2',
        [JSON.stringify(updated), platformRecord.id]
      );
    }

    // Save media reference
    let mediaId = null;
    if (mediaUrl) {
      const mediaDbRes = await query(
        `INSERT INTO media_uploads (user_id, file_name, file_type, bucket_path, public_url)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id`,
        [userId, fileName, mediaType, 'external_api', mediaUrl]
      );
      mediaId = mediaDbRes.rows[0].id;
    }

    // Log the post
    const postStatus = result.success ? 'posted' : 'failed';
    const resultsMap = { [targetPlatform]: result };

    await query(
      `INSERT INTO posts (user_id, media_id, caption, platforms, status, results)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        userId,
        mediaId,
        targetPlatform === 'youtube' ? youtubeTitle : (caption || ''),
        [targetPlatform],
        postStatus,
        JSON.stringify(resultsMap),
      ]
    );

    return apiJsonResponse({
      success: result.success,
      postId: result.postId || null,
      error: result.error || null,
      platform: targetPlatform,
    }, result.success ? 200 : 500);

  } catch (err) {
    console.error('Publish API Error:', err);
    return apiJsonResponse({ error: err.message || 'Internal Server Error' }, 500);
  }
}
