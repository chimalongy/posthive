import { postToFacebook } from '@/lib/platformPosters/facebook';
import { postToInstagram } from '@/lib/platformPosters/instagram';
import { postToTwitter } from '@/lib/platformPosters/twitter';
import { postToYouTube } from '@/lib/platformPosters/youtube';
import { postToTikTok } from '@/lib/platformPosters/tiktok';
import { postToBluesky } from '@/lib/platformPosters/bluesky';
import { postToMastodon } from '@/lib/platformPosters/mastodon';
import { query } from '@/lib/db';
import { getSessionUser } from '@/lib/auth';
import { parseYoutubeOptions } from '@/lib/youtubeOptions';

export async function GET() {
  try {
    const user = await getSessionUser();
    if (!user) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // 1. Fetch posts for the user
    const postsRes = await query(
      'SELECT * FROM posts WHERE user_id = $1 ORDER BY created_at DESC',
      [user.id]
    );
    const posts = postsRes.rows || [];

    // 2. Fetch media details for those posts to build mediaMap
    const mediaIds = posts.map((p) => p.media_id).filter(Boolean);
    const mediaMap = {};

    if (mediaIds.length > 0) {
      const mediaRes = await query(
        'SELECT id, file_type, public_url FROM media_uploads WHERE id = ANY($1)',
        [mediaIds]
      );
      mediaRes.rows.forEach((m) => {
        mediaMap[m.id] = m;
      });
    }

    return new Response(JSON.stringify({ posts, mediaMap }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err) {
    console.error('GET Posts Error:', err);
    return new Response(JSON.stringify({ error: 'Internal Server Error' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}

export async function POST(req) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const body = await req.json();

    const {
      platforms: selectedPlatformNames,
      caption,
      media_id,
      scheduled_at,
      youtube_title,
      youtube_description,
      youtube_privacy_status,
      youtube_tags,
      youtube_category_id,
      youtube_made_for_kids,
      youtube_ai_generated,
      youtube_thumbnail_url,
    } = body;

    const ytTitle = (youtube_title || caption || 'PostHive Upload').trim().slice(0, 100);
    const youtubeDescriptionInput = (youtube_description || '').trim();
    const captionText = (caption || '').trim();
    const ytDescription = youtubeDescriptionInput || captionText || ytTitle;
    const youtubeDescriptionSource = youtubeDescriptionInput
      ? 'youtube_description'
      : captionText
        ? 'caption'
        : 'youtube_title';
    const youtubeOptionsResult =
      Array.isArray(selectedPlatformNames) && selectedPlatformNames.includes('youtube')
      ? parseYoutubeOptions(body)
      : { options: {} };
    if (youtubeOptionsResult.error) {
      return new Response(JSON.stringify({ error: youtubeOptionsResult.error }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    const ytOptions = {
      privacyStatus: youtube_privacy_status || 'public',
      tags: youtube_tags || null,
      categoryId: youtube_category_id || null,
      ...(typeof youtube_made_for_kids === 'boolean' ? { madeForKids: youtube_made_for_kids } : {}),
      ...(typeof youtube_ai_generated === 'boolean' ? { aiGenerated: youtube_ai_generated } : {}),
      ...youtubeOptionsResult.options,
    };
    const ytThumb = youtube_thumbnail_url?.trim() || null;

    if (!selectedPlatformNames || !Array.isArray(selectedPlatformNames) || selectedPlatformNames.length === 0) {
      return new Response(JSON.stringify({ error: 'No platforms selected' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // ── Scheduling path ────────────────────────────────────────────────────────
    if (scheduled_at) {
      const scheduleDate = new Date(scheduled_at);
      const now = new Date();

      if (isNaN(scheduleDate.getTime())) {
        return new Response(JSON.stringify({ error: 'Invalid scheduled_at date' }), {
          status: 400,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      // Require at least 2 minutes in the future
      const minFuture = new Date(now.getTime() + 2 * 60 * 1000);
      if (scheduleDate < minFuture) {
        return new Response(
          JSON.stringify({ error: 'Scheduled time must be at least 2 minutes in the future.' }),
          { status: 400, headers: { 'Content-Type': 'application/json' } }
        );
      }

      const {
        shouldDeferScheduleToCloudflare,
        isCloudflareScheduleDispatcherEnabled,
      } = await import('@/lib/qstash');
      const dispatchPending = shouldDeferScheduleToCloudflare(scheduleDate);
      if (dispatchPending && !isCloudflareScheduleDispatcherEnabled()) {
        return new Response(
          JSON.stringify({
            error: 'Schedules more than 7 days ahead require the Cloudflare dispatcher. Deploy the Worker, set a 32-byte CLOUDFLARE_DISPATCHER_SECRET, enable CLOUDFLARE_SCHEDULE_DISPATCH_ENABLED, and configure QSTASH_TOKEN and NEXT_PUBLIC_APP_URL.',
          }),
          { status: 503, headers: { 'Content-Type': 'application/json' } }
        );
      }

      const initialResults = { qstashDispatchPending: dispatchPending };
      const otherPlatforms = [...selectedPlatformNames];

      // Persist YouTube metadata for the QStash delayed queue.
      if (selectedPlatformNames.includes('youtube')) {
        initialResults._scheduled_meta = {
          youtubeTitle: ytTitle,
          youtubeDescription: ytDescription,
          youtubeDescriptionInput: youtubeDescriptionInput || null,
          youtubeDescriptionSource,
          youtubeThumbnailUrl: ytThumb,
          privacyStatus: ytOptions.privacyStatus,
          tags: ytOptions.tags,
          categoryId: ytOptions.categoryId,
          madeForKids: ytOptions.madeForKids,
          aiGenerated: ytOptions.aiGenerated,
          videoLanguage: ytOptions.videoLanguage,
          audioLanguage: ytOptions.audioLanguage,
          notifySubscribers: ytOptions.notifySubscribers,
          recordingDetails: ytOptions.recordingDetails,
        };
      }

      // Insert the post with status = 'scheduled'
      const postRes = await query(
        `INSERT INTO posts (user_id, media_id, caption, platforms, status, scheduled_at, results)
         VALUES ($1, $2, $3, $4, 'scheduled', $5, $6::jsonb)
         RETURNING id`,
        [user.id, media_id || null, caption || '', selectedPlatformNames, scheduleDate, JSON.stringify(initialResults)]
      );
      const postId = postRes.rows[0].id;

      let qstashMessageId = null;

      // If other platforms exist, enqueue them to QStash
      if (otherPlatforms.length > 0 && !dispatchPending) {
        try {
          const { qstashClient, getScheduledPostCallbackUrl } = await import('@/lib/qstash');
          const qstashRes = await qstashClient.publishJSON({
            url: getScheduledPostCallbackUrl(),
            body: { postId, userId: user.id },
            notBefore: Math.floor(scheduleDate.getTime() / 1000),
            deduplicationId: `posthive-scheduled-${postId}`,
          });

          qstashMessageId = qstashRes.messageId;
          await query('UPDATE posts SET qstash_message_id = $1 WHERE id = $2', [qstashMessageId, postId]);
        } catch (queueError) {
          await query(
            `UPDATE posts SET status = 'failed', results = $1::jsonb WHERE id = $2`,
            [
              JSON.stringify({
                ...initialResults,
                error: `Failed to enqueue scheduled post: ${queueError.message}`,
              }),
              postId,
            ]
          );
          throw queueError;
        }
      }

      return new Response(
        JSON.stringify({
          scheduled: true,
          postId,
          scheduledAt: scheduleDate.toISOString(),
          messageId: qstashMessageId,
          dispatchPending,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    // ── Immediate posting path (unchanged) ────────────────────────────────────

    // 1. Fetch Media details
    let mediaUrl = null;
    let isVideo = false;
    let mediaType = 'image/jpeg';

    if (media_id) {
      const mediaRes = await query(
        'SELECT * FROM media_uploads WHERE id = $1 AND user_id = $2',
        [media_id, user.id]
      );
      const mediaData = mediaRes.rows[0];
      
      if (!mediaData) {
        return new Response(JSON.stringify({ error: 'Media not found' }), {
          status: 404,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      
      mediaUrl = mediaData.public_url;
      mediaType = mediaData.file_type;
      isVideo = mediaType?.startsWith('video/');
    }

    if (selectedPlatformNames.includes('youtube') && (!mediaUrl || !isVideo)) {
      return new Response(
        JSON.stringify({ error: 'YouTube requires a video file for uploading.' }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }

    // 2. Fetch User's Connected Platforms
    const platformsRes = await query(
      'SELECT * FROM connected_platforms WHERE user_id = $1 AND is_active = TRUE',
      [user.id]
    );
    const connectedPlatforms = platformsRes.rows || [];

    const results = [];

    // 3. Process each selected platform
    for (const platformName of selectedPlatformNames) {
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
            result = await postToFacebook(creds, mediaUrl, caption, isVideo, mediaType);
            break;
          case 'instagram':
            result = await postToInstagram(creds, mediaUrl, caption, isVideo, mediaType);
            break;
          case 'twitter':
            result = await postToTwitter(creds, mediaUrl, caption, isVideo);
            break;
          case 'youtube':
            result = await postToYouTube(creds, mediaUrl, ytTitle, ytDescription, ytThumb, ytOptions);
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
            results.push({ platform: platformName, success: false, error: `Unsupported platform: ${platformName}` });
            continue;
        }

        results.push({ ...result, platform: platformName });

        // Update tokens if they were refreshed during posting
        if (result.updatedTokens) {
          const updated = { ...creds, ...result.updatedTokens };
          await query(
            'UPDATE connected_platforms SET credentials = $1 WHERE id = $2',
            [JSON.stringify(updated), platformRecord.id]
          );
        }
      } catch (err) {
        console.error(`Posting error for ${platformName}:`, err);
        results.push({ platform: platformName, success: false, error: err.message || 'Unexpected error occurred.' });
      }
    }

    // 4. Save the post record to the database
    const allSucceeded = results.every((r) => r.success);
    const allFailed = results.every((r) => !r.success);
    const postStatus = allSucceeded ? 'posted' : allFailed ? 'failed' : 'partial';

    const resultsMap = {};
    results.forEach((r) => { resultsMap[r.platform] = r; });

    await query(
      `INSERT INTO posts (user_id, media_id, caption, platforms, status, results)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        user.id,
        media_id || null,
        caption || '',
        selectedPlatformNames,
        postStatus,
        JSON.stringify(resultsMap),
      ]
    );

    return new Response(JSON.stringify({ results }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err) {
    console.error('Post API Error:', err);
    return new Response(JSON.stringify({ error: err.message || 'Internal Server Error' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}
