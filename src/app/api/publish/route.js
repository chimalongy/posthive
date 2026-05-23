import { postToFacebook } from '@/lib/platformPosters/facebook';
import { postToInstagram } from '@/lib/platformPosters/instagram';
import { postToTwitter } from '@/lib/platformPosters/twitter';
import { postToYouTube } from '@/lib/platformPosters/youtube';
import { postToTikTok } from '@/lib/platformPosters/tiktok';
import { postToBluesky } from '@/lib/platformPosters/bluesky';
import { postToMastodon } from '@/lib/platformPosters/mastodon';
import { query } from '@/lib/db';
import crypto from 'crypto';

export async function POST(req) {
  try {
    // 1. Authenticate via Bearer Token or x-api-key header
    const authHeader = req.headers.get('authorization') || '';
    let apiKey = '';
    
    if (authHeader.startsWith('Bearer ')) {
      apiKey = authHeader.substring(7).trim();
    } else {
      apiKey = req.headers.get('x-api-key') || '';
    }

    if (!apiKey) {
      return new Response(JSON.stringify({ error: 'Unauthorized: Missing API Key' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const keyHash = crypto.createHash('sha256').update(apiKey).digest('hex');
    
    const keyRes = await query(
      'SELECT user_id, id FROM api_keys WHERE key_hash = $1',
      [keyHash]
    );

    if (keyRes.rows.length === 0) {
      return new Response(JSON.stringify({ error: 'Unauthorized: Invalid API Key' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const dbKey = keyRes.rows[0];
    const userId = dbKey.user_id;

    // Update last used timestamp
    await query('UPDATE api_keys SET last_used = NOW() WHERE id = $1', [dbKey.id]);

    // 2. Parse request JSON body
    const body = await req.json();
    const { platform } = body;

    if (!platform || typeof platform !== 'string') {
      return new Response(JSON.stringify({ error: 'Missing or invalid "platform" string parameter' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const targetPlatform = platform.toLowerCase();
    const supportedPlatforms = ['facebook', 'instagram', 'twitter', 'youtube', 'tiktok', 'bluesky', 'mastodon'];
    if (!supportedPlatforms.includes(targetPlatform)) {
      return new Response(JSON.stringify({ error: `Unsupported platform: "${platform}". Must be one of: ${supportedPlatforms.join(', ')}` }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const mediaUrl = body.mediaUrl || body.media_url;
    const caption = body.caption;

    // YouTube specific parameters
    let youtubeTitle = '';
    let youtubeDescription = '';
    let youtubeThumbnailUrl = '';

    if (targetPlatform === 'youtube') {
      youtubeTitle = body.post_title || body.postTitle;
      youtubeDescription = body.description;
      youtubeThumbnailUrl = body.thumbnail_url || body.thumbnailUrl;

      if (!youtubeTitle || !mediaUrl || !youtubeThumbnailUrl || !youtubeDescription) {
        return new Response(JSON.stringify({
          error: 'For YouTube posting, you must provide: post_title, media_url, thumbnail_url, and description'
        }), {
          status: 400,
          headers: { 'Content-Type': 'application/json' },
        });
      }
    }

    // 3. Resolve file type and category if mediaUrl is provided
    let isVideo = false;
    let mediaType = 'image/jpeg';
    let fileName = 'api_upload';

    if (mediaUrl) {
      try {
        const urlObj = new URL(mediaUrl);
        const pathParts = urlObj.pathname.split('/');
        const lastPart = pathParts[pathParts.length - 1];
        if (lastPart && lastPart.includes('.')) {
          fileName = lastPart;
        }
      } catch (e) {
        // ignore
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
    }

    // 4. Check if user's connected platform is connected and active
    const platformRes = await query(
      'SELECT * FROM connected_platforms WHERE user_id = $1 AND platform = $2 AND is_active = TRUE',
      [userId, targetPlatform]
    );

    if (platformRes.rows.length === 0) {
      return new Response(JSON.stringify({ error: `Platform "${targetPlatform}" is not connected or is inactive for this user.` }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const platformRecord = platformRes.rows[0];
    const creds = platformRecord.credentials;
    let result;

    // 5. Post to the social media platform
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
        return new Response(JSON.stringify({ error: `Unsupported platform: ${targetPlatform}` }), {
          status: 400,
          headers: { 'Content-Type': 'application/json' },
        });
    }

    // 6. Update OAuth credentials/tokens in database if they were refreshed
    if (result.updatedTokens) {
      const updated = { ...creds, ...result.updatedTokens };
      await query(
        'UPDATE connected_platforms SET credentials = $1 WHERE id = $2',
        [JSON.stringify(updated), platformRecord.id]
      );
    }

    // 7. Save programmatic media upload reference to DB if URL provided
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

    // 8. Log the programmatic post to database for dashboard tracking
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
        JSON.stringify(resultsMap)
      ]
    );

    // 9. Return result response
    return new Response(JSON.stringify({
      success: result.success,
      postId: result.postId || null,
      error: result.error || null,
      platform: targetPlatform
    }), {
      status: result.success ? 200 : 500,
      headers: { 'Content-Type': 'application/json' },
    });

  } catch (err) {
    console.error('Publish API General Error:', err);
    return new Response(JSON.stringify({ error: err.message || 'Internal Server Error' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}
