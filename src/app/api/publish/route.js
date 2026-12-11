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

/**
 * GET /api/publish - Query active connected platforms for the authenticated API key
 */
export async function GET(req) {
  try {
    const auth = await authenticateApiKey(req);
    if (auth.error) {
      return apiJsonResponse({ error: auth.error }, auth.status);
    }
    const userId = auth.userId;

    const res = await query(
      'SELECT platform, connected_at, is_active FROM connected_platforms WHERE user_id = $1 AND is_active = TRUE',
      [userId]
    );

    const activePlatforms = (res.rows || []).map((r) => r.platform.toLowerCase());
    return apiJsonResponse({
      success: true,
      platforms: activePlatforms,
    });
  } catch (err) {
    console.error('Publish API GET Error:', err);
    return apiJsonResponse({ error: err.message || 'Internal Server Error' }, 500);
  }
}

/**
 * POST /api/publish - Publish or schedule content to one or more platforms
 */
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
    const scheduled_at = body.scheduled_at || body.scheduledAt || null;

    // Accept array `platforms` or singular `platform`
    const rawPlatforms = body.platforms || (body.platform ? [body.platform] : []);
    const targetPlatforms = (Array.isArray(rawPlatforms) ? rawPlatforms : [rawPlatforms])
      .map((p) => String(p).toLowerCase().trim())
      .filter(Boolean);

    if (targetPlatforms.length === 0) {
      return apiJsonResponse({ error: 'Missing or invalid "platform" or "platforms" parameter' }, 400);
    }

    for (const p of targetPlatforms) {
      if (!supportedPlatforms.includes(p)) {
        return apiJsonResponse(
          { error: `Unsupported platform: "${p}". Must be one of: ${supportedPlatforms.join(', ')}` },
          400
        );
      }
    }

    const mediaUrl = body.mediaUrl || body.media_url;
    const caption = body.caption || '';
    const tags = body.tags || body.channel_tags || body.channelTags || null;
    const privacyStatus = body.privacy_status || body.privacyStatus || (body.upload_as_private ? 'private' : null);
    const uploadAsPrivate = Boolean(body.upload_as_private || body.youtube_upload_private);

    // YouTube-specific params (forwarded to Anaella POST /v1/posts)
    const youtubeTitle = (body.post_title || body.postTitle || body.title || caption).slice(0, 100);
    const youtubeDescription = body.description || caption;
    const youtubeThumbnailUrl = body.thumbnail_url || body.thumbnailUrl || null;
    const youtubeCategoryId = body.category_id || body.categoryId || null;
    const rawMadeForKids = body.made_for_kids ?? body.madeForKids;
    const youtubeMadeForKids = typeof rawMadeForKids === 'boolean' ? rawMadeForKids : undefined;
    const rawAiGenerated = body.ai_generated ?? body.aiGenerated;
    const youtubeAiGenerated = typeof rawAiGenerated === 'boolean' ? rawAiGenerated : undefined;

    if (targetPlatforms.includes('youtube') && (!youtubeTitle || !mediaUrl || !youtubeDescription)) {
      return apiJsonResponse(
        { error: 'For YouTube posting, you must provide: post_title, media_url, and description. thumbnail_url is optional.' },
        400
      );
    }

    // 3. Resolve media type
    let isVideo = false;
    let mediaType = 'image/jpeg';
    let fileName = 'api_upload';

    if (mediaUrl) {
      ({ isVideo, mediaType, fileName } = await resolveMediaType(mediaUrl));
    }

    if (targetPlatforms.includes('youtube') && !isVideo) {
      return apiJsonResponse(
        { error: 'YouTube only supports video files. Please provide a valid video URL in media_url.' },
        400
      );
    }

    // 4. Verify connected platforms for user
    const platformsRes = await query(
      'SELECT * FROM connected_platforms WHERE user_id = $1 AND is_active = TRUE',
      [userId]
    );
    const userPlatforms = platformsRes.rows || [];

    for (const p of targetPlatforms) {
      const found = userPlatforms.find((up) => up.platform === p);
      if (!found) {
        return apiJsonResponse(
          { error: `Platform "${p}" is not connected or is inactive for this account.` },
          400
        );
      }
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

      // Save media reference to DB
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

      const scheduledMeta = {
        _scheduled_meta: {
          mediaUrl,
          isVideo,
          mediaType,
          tags,
          privacyStatus,
          uploadAsPrivate,
          youtubeTitle,
          youtubeDescription,
          youtubeThumbnailUrl,
          categoryId: youtubeCategoryId,
          madeForKids: youtubeMadeForKids,
          aiGenerated: youtubeAiGenerated,
        },
      };

      const scheduledResults = {};

      for (const targetPlatform of targetPlatforms) {
        const platformRecord = userPlatforms.find((up) => up.platform === targetPlatform);
        const creds = platformRecord.credentials;

        // Option: Native Anaella Scheduling for YouTube
        const isYtNative =
          targetPlatform === 'youtube' &&
          (body.youtube_schedule_type === 'anaella' ||
            body.youtube_schedule_type === 'youtube_native' ||
            body.youtube_schedule === 'native' ||
            uploadAsPrivate);

        if (isYtNative) {
          const ytPrivacy = uploadAsPrivate ? 'private' : (privacyStatus || 'public');
          const ytResult = await postToYouTube(
            creds,
            mediaUrl,
            youtubeTitle,
            youtubeDescription,
            youtubeThumbnailUrl,
            {
              publishAt: scheduleDate,
              privacyStatus: ytPrivacy,
              tags,
              categoryId: youtubeCategoryId,
              madeForKids: youtubeMadeForKids,
              aiGenerated: youtubeAiGenerated,
            }
          );

          if (!ytResult.success) {
            return apiJsonResponse(
              { error: `YouTube scheduling via Anaella failed: ${ytResult.error}` },
              500
            );
          }

          const ytScheduledEntry = {
            ...ytResult,
            platform: 'youtube',
            scheduledOnYouTube: true,
            privacyStatus: ytPrivacy,
          };

          const ytPostRes = await query(
            `INSERT INTO posts (user_id, media_id, caption, platforms, status, scheduled_at, results)
             VALUES ($1, $2, $3, $4, 'scheduled', $5, $6::jsonb)
             RETURNING id`,
            [
              userId,
              mediaId,
              youtubeTitle,
              ['youtube'],
              scheduleDate,
              JSON.stringify({ youtube: ytScheduledEntry }),
            ]
          );

          scheduledResults.youtube = {
            ...ytScheduledEntry,
            dbPostId: ytPostRes.rows[0].id,
          };
          continue;
        }

        // Standard QStash scheduled post
        const postCaption = targetPlatform === 'youtube' ? youtubeTitle : (caption || youtubeTitle);
        const postRes = await query(
          `INSERT INTO posts (user_id, media_id, caption, platforms, status, scheduled_at, results)
           VALUES ($1, $2, $3, $4, 'scheduled', $5, $6::jsonb)
           RETURNING id`,
          [userId, mediaId, postCaption, [targetPlatform], scheduleDate, JSON.stringify(scheduledMeta)]
        );
        const postId = postRes.rows[0].id;

        try {
          const { qstashClient } = await import('@/lib/qstash');
          const appUrl = (process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000').replace(/\/$/, '');
          const qstashRes = await qstashClient.publishJSON({
            url: `${appUrl}/api/post-scheduled`,
            body: { postId, userId },
            notBefore: Math.floor(scheduleDate.getTime() / 1000),
          });

          await query('UPDATE posts SET qstash_message_id = $1 WHERE id = $2', [qstashRes.messageId, postId]);
          scheduledResults[targetPlatform] = {
            scheduled: true,
            postId,
            messageId: qstashRes.messageId,
          };
        } catch (qstashErr) {
          console.warn('[Publish API] QStash scheduling warning:', qstashErr.message);
          scheduledResults[targetPlatform] = { scheduled: true, postId };
        }
      }

      const single = targetPlatforms.length === 1 ? targetPlatforms[0] : null;
      return apiJsonResponse({
        scheduled: true,
        success: true,
        platform: single,
        platforms: targetPlatforms,
        scheduledAt: scheduleDate.toISOString(),
        ...(scheduledResults.youtube?.anaellaPostId
          ? { anaellaPostId: scheduledResults.youtube.anaellaPostId }
          : {}),
        ...(scheduledResults.youtube?.youtubeUrl
          ? { youtubeUrl: scheduledResults.youtube.youtubeUrl }
          : {}),
        results: scheduledResults,
      });
    }

    // ── Immediate posting path ────────────────────────────────────────────────
    const immediateResults = {};

    for (const targetPlatform of targetPlatforms) {
      const platformRecord = userPlatforms.find((up) => up.platform === targetPlatform);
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
          result = await postToYouTube(
            creds,
            mediaUrl,
            youtubeTitle,
            youtubeDescription,
            youtubeThumbnailUrl,
            {
              privacyStatus: uploadAsPrivate ? 'private' : (privacyStatus || 'public'),
              tags,
              categoryId: youtubeCategoryId,
              madeForKids: youtubeMadeForKids,
              aiGenerated: youtubeAiGenerated,
            }
          );
          break;
        case 'tiktok': {
          let tiktokCaption = caption || youtubeDescription || youtubeTitle || '';
          result = await postToTikTok(creds, mediaUrl, tiktokCaption, mediaType, { tags });
          break;
        }
        case 'bluesky':
          result = await postToBluesky(creds, mediaUrl, caption, isVideo, mediaType);
          break;
        case 'mastodon':
          result = await postToMastodon(creds, mediaUrl, caption, isVideo, mediaType);
          break;
        default:
          result = { success: false, error: `Unsupported platform: ${targetPlatform}` };
      }

      immediateResults[targetPlatform] = result;

      // Persist refreshed OAuth tokens
      if (result.updatedTokens) {
        const updated = { ...creds, ...result.updatedTokens };
        await query(
          'UPDATE connected_platforms SET credentials = $1 WHERE id = $2',
          [JSON.stringify(updated), platformRecord.id]
        );
      }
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

    const allSuccess = Object.values(immediateResults).every((r) => r.success);
    const anySuccess = Object.values(immediateResults).some((r) => r.success);
    const postStatus = allSuccess ? 'posted' : anySuccess ? 'partial' : 'failed';

    await query(
      `INSERT INTO posts (user_id, media_id, caption, platforms, status, results)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        userId,
        mediaId,
        youtubeTitle || caption || '',
        targetPlatforms,
        postStatus,
        JSON.stringify(immediateResults),
      ]
    );

    const singlePlatform = targetPlatforms.length === 1 ? targetPlatforms[0] : null;
    const primaryResult = singlePlatform ? immediateResults[singlePlatform] : null;

    return apiJsonResponse(
      {
        success: anySuccess,
        platform: singlePlatform,
        platforms: targetPlatforms,
        postId: primaryResult?.postId || null,
        error: allSuccess ? null : Object.values(immediateResults).map((r) => r.error).filter(Boolean).join('; '),
        results: immediateResults,
        ...(immediateResults.youtube?.anaellaPostId
          ? {
              anaellaPostId: immediateResults.youtube.anaellaPostId,
              ...(immediateResults.youtube.youtubeUrl ? { youtubeUrl: immediateResults.youtube.youtubeUrl } : {}),
            }
          : {}),
        ...(immediateResults.tiktok?.postId ? { tiktokPostId: immediateResults.tiktok.postId } : {}),
      },
      anySuccess ? 200 : 500
    );
  } catch (err) {
    console.error('Publish API Error:', err);
    return apiJsonResponse({ error: err.message || 'Internal Server Error' }, 500);
  }
}
