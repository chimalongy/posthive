/**
 * PostHive — YouTube poster using the YouTube Data API v3.
 */

const VALID_PRIVACY_STATUSES = new Set(['public', 'unlisted', 'private']);

/**
 * Normalize tags input (array or comma-separated string).
 *
 * @param {string[]|string|null|undefined} tags
 * @returns {string[]}
 */
function normalizeTags(tags) {
  if (Array.isArray(tags)) {
    return tags
      .map((t) => String(t).trim().replace(/^#/, ''))
      .filter(Boolean);
  }
  if (typeof tags === 'string' && tags.trim()) {
    return tags
      .split(',')
      .map((t) => t.trim().replace(/^#/, ''))
      .filter(Boolean);
  }
  return [];
}

/**
 * Upload and publish (or schedule) a video through YouTube Data API v3.
 *
 * @param {object} credentials - Stored platform credentials from connected_platforms
 * @param {string} credentials.accessToken - Google OAuth access token
 * @param {string} credentials.refreshToken - Google OAuth refresh token
 * @param {string} credentials.channelId - Connected YouTube channel ID
 * @param {string|null} mediaUrl - Publicly accessible video URL
 * @param {string} titleOrCaption - Video title (max 100 chars) or fallback caption
 * @param {string|null|object} [description] - Video description (or options object for legacy callers)
 * @param {string|null|object} [thumbnailUrl] - Public HTTPS JPEG/PNG thumbnail URL (or options object)
 * @param {object} [options] - Additional YouTube Data API upload parameters
 * @param {string|Date|null} [options.publishAt] - ISO-8601 timestamp or Date to schedule
 * @param {string|null} [options.when] - Optional ISO-8601 publication time
 * @param {'public'|'unlisted'|'private'} [options.privacyStatus]
 * @param {string[]|string} [options.tags]
 * @param {string} [options.categoryId]
 * @param {boolean} [options.madeForKids]
 * @param {boolean} [options.aiGenerated]
 * @returns {Promise<{
 *   success: boolean,
 *   postId?: string,
 *   youtubeUrl?: string|null,
 *   status?: string,
 *   privacyStatus?: string,
 *   scheduledAt?: string|null,
 *   scheduledOnYouTube?: boolean,
 *   note?: string,
 *   error?: string
 * }>}
 */
export async function postToYouTube(
  credentials,
  mediaUrl,
  titleOrCaption,
  description = null,
  thumbnailUrl = null,
  options = {}
) {
  const opts =
    typeof description === 'object' && description !== null && !Array.isArray(description)
      ? description
      : typeof thumbnailUrl === 'object' && thumbnailUrl !== null && !Array.isArray(thumbnailUrl)
        ? thumbnailUrl
        : options || {};

  const isMimeType =
    typeof description === 'string' &&
    /^(?:video|image)\/[a-z0-9.+-]+$/i.test(description.trim());
  const resolvedDescription =
    typeof description === 'string' && !isMimeType ? description : '';
  const resolvedThumbnail =
    typeof thumbnailUrl === 'string' ? thumbnailUrl : null;

  if (!credentials?.refreshToken && !credentials?.accessToken) {
    return { success: false, error: 'Missing YouTube OAuth credentials. Please reconnect YouTube.' };
  }
  if (!mediaUrl) {
    return { success: false, error: 'YouTube requires a video file URL.' };
  }

  const rawPrivacy = String(opts.privacyStatus || 'public').toLowerCase().trim();
  const finalPrivacy = VALID_PRIVACY_STATUSES.has(rawPrivacy) ? rawPrivacy : 'public';
  let publishAt = opts.publishAt || opts.when || null;
  if (publishAt) {
    const date = new Date(publishAt);
    if (isNaN(date.getTime())) return { success: false, error: 'Invalid YouTube publishAt date.' };
    publishAt = date.toISOString();
  }

  try {
    let accessToken = credentials.accessToken;
    if (
      (!accessToken || Number(credentials.tokenExpiresAt || 0) <= Date.now() + 60_000) &&
      credentials.refreshToken
    ) {
      const refreshRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: credentials.clientId,
          client_secret: credentials.clientSecret,
          refresh_token: credentials.refreshToken,
          grant_type: 'refresh_token',
        }),
      });
      const refreshData = await refreshRes.json();
      if (!refreshRes.ok || !refreshData.access_token) {
        throw new Error(refreshData.error_description || 'Failed to refresh YouTube access token');
      }
      accessToken = refreshData.access_token;
      credentials = {
        ...credentials,
        accessToken,
        tokenExpiresAt: Date.now() + (Number(refreshData.expires_in || 3600) * 1000),
      };
    }
    if (!accessToken) throw new Error('Missing YouTube access token');

    const mediaRes = await fetch(mediaUrl);
    if (!mediaRes.ok) throw new Error(`Failed to download video: HTTP ${mediaRes.status}`);
    const contentType = mediaRes.headers.get('content-type')?.split(';')[0] || 'video/mp4';
    if (!contentType.startsWith('video/')) {
      throw new Error(`YouTube media must be a video, received ${contentType}`);
    }
    const videoBuffer = Buffer.from(await mediaRes.arrayBuffer());

    const snippet = {
      title: (titleOrCaption || 'PostHive Upload').trim().slice(0, 100),
      description: (resolvedDescription || titleOrCaption || '').trim(),
      ...(normalizeTags(opts.tags).length ? { tags: normalizeTags(opts.tags) } : {}),
      ...(opts.categoryId ? { categoryId: String(opts.categoryId).trim() } : {}),
      ...(opts.videoLanguage ? { defaultLanguage: opts.videoLanguage } : {}),
      ...(opts.audioLanguage ? { defaultAudioLanguage: opts.audioLanguage } : {}),
    };

    // YouTube requires scheduled uploads to remain private until publishAt.
    const privacyStatus = publishAt ? 'private' : finalPrivacy;
    const status = {
      privacyStatus,
      ...(publishAt ? { publishAt } : {}),
      ...(typeof opts.madeForKids === 'boolean' ? { selfDeclaredMadeForKids: opts.madeForKids } : {}),
      ...(typeof opts.aiGenerated === 'boolean' ? { selfDeclaredContainsSyntheticMedia: opts.aiGenerated } : {}),
    };
    const requestParts = ['snippet', 'status'];
    const uploadBody = { snippet, status };
    if (opts.recordingDetails) {
      requestParts.push('recordingDetails');
      uploadBody.recordingDetails = opts.recordingDetails;
    }

    const uploadParams = new URLSearchParams({
      uploadType: 'resumable',
      part: requestParts.join(','),
      notifySubscribers: String(opts.notifySubscribers !== false),
    });

    const initiateRes = await fetch(
      `https://www.googleapis.com/upload/youtube/v3/videos?${uploadParams}`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
          'X-Upload-Content-Type': contentType,
          'X-Upload-Content-Length': String(videoBuffer.length),
        },
        body: JSON.stringify(uploadBody),
      }
    );
    if (!initiateRes.ok) {
      const errorBody = await initiateRes.text();
      throw new Error(`YouTube resumable upload failed (${initiateRes.status}): ${errorBody}`);
    }

    const uploadUrl = initiateRes.headers.get('location');
    if (!uploadUrl) throw new Error('YouTube upload did not return a resumable upload URL');

    const uploadRes = await fetch(uploadUrl, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': contentType,
        'Content-Length': String(videoBuffer.length),
      },
      body: videoBuffer,
      duplex: 'half',
    });
    const uploadData = await uploadRes.json();
    if (!uploadRes.ok) {
      throw new Error(uploadData.error?.message || `YouTube video upload failed (${uploadRes.status})`);
    }

    let thumbnailResult = null;
    if (resolvedThumbnail) {
      try {
        const thumbnailRes = await fetch(resolvedThumbnail);
        if (!thumbnailRes.ok) {
          throw new Error(`Failed to download thumbnail: HTTP ${thumbnailRes.status}`);
        }

        const thumbnailType = thumbnailRes.headers.get('content-type')?.split(';')[0]?.toLowerCase();
        if (!['image/jpeg', 'image/png'].includes(thumbnailType)) {
          throw new Error(`Thumbnail must be JPEG or PNG; received ${thumbnailType || 'unknown content type'}`);
        }

        const thumbnailBuffer = Buffer.from(await thumbnailRes.arrayBuffer());
        if (thumbnailBuffer.length < 4 || thumbnailBuffer.length > 50 * 1024 * 1024) {
          throw new Error('Thumbnail file must be between 4 bytes and 50 MiB');
        }

        const thumbnailUploadRes = await fetch(
          `https://youtube.googleapis.com/upload/youtube/v3/thumbnails/set?videoId=${encodeURIComponent(uploadData.id)}`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${accessToken}`,
              'Content-Type': thumbnailType,
              'Content-Length': String(thumbnailBuffer.length),
            },
            body: thumbnailBuffer,
            duplex: 'half',
          }
        );
        const thumbnailResponseText = await thumbnailUploadRes.text();
        if (!thumbnailUploadRes.ok) {
          let message = thumbnailResponseText;
          try {
            const errorData = JSON.parse(thumbnailResponseText);
            message = errorData.error?.message || message;
          } catch {
            // Keep the response text when YouTube returns a non-JSON error.
          }
          throw new Error(`YouTube thumbnail upload failed (${thumbnailUploadRes.status}): ${message}`);
        }

        thumbnailResult = { success: true };
      } catch (thumbnailError) {
        console.error('[YouTube Data API] Thumbnail upload failed:', thumbnailError);
        thumbnailResult = { success: false, error: thumbnailError.message };
      }
    }

    return {
      success: true,
      postId: uploadData.id,
      youtubeVideoId: uploadData.id,
      youtubeUrl: `https://www.youtube.com/watch?v=${uploadData.id}`,
      status: publishAt ? 'scheduled' : 'uploaded',
      privacyStatus,
      scheduledAt: publishAt,
      scheduledOnYouTube: Boolean(publishAt),
      ...(thumbnailResult ? { thumbnail: thumbnailResult } : {}),
      updatedTokens: {
        accessToken: credentials.accessToken,
        refreshToken: credentials.refreshToken,
        tokenExpiresAt: credentials.tokenExpiresAt,
      },
    };
  } catch (error) {
    console.error('[YouTube Data API] Upload error:', error);
    return { success: false, error: error.message || 'Failed to upload video to YouTube' };
  }
}
