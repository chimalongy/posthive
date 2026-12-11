/**
 * PostHive — YouTube Poster via Anaella API
 * Documentation: https://api.anaella.com/swagger (POST /v1/posts)
 */

import { createAnaellaPost } from '@/lib/anaella';

const VALID_PRIVACY_STATUSES = new Set(['public', 'unlisted', 'private']);

/**
 * Normalize tags input (array or comma-separated string) into Anaella's string[] format.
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
 * Upload and publish (or schedule) a video to YouTube via Anaella.
 *
 * @param {object} credentials - Stored platform credentials from connected_platforms
 * @param {string} credentials.anaellaApiKey - User's Anaella API key (ana_...)
 * @param {string} credentials.channelId - Connected YouTube channel ID in Anaella
 * @param {string|null} mediaUrl - Publicly accessible video URL
 * @param {string} titleOrCaption - Video title (max 100 chars) or fallback caption
 * @param {string|null|object} [description] - Video description (or options object for legacy callers)
 * @param {string|null|object} [thumbnailUrl] - Public HTTPS JPEG/PNG thumbnail URL (or options object)
 * @param {object} [options] - Additional YouTube/Anaella upload parameters
 * @param {string|Date|null} [options.publishAt] - ISO-8601 timestamp or Date to schedule in Anaella
 * @param {string|null} [options.when] - Explicit Anaella `when` value ("now", "draft", or ISO-8601)
 * @param {'public'|'unlisted'|'private'} [options.privacyStatus]
 * @param {string[]|string} [options.tags]
 * @param {string} [options.categoryId]
 * @param {boolean} [options.madeForKids]
 * @param {boolean} [options.aiGenerated]
 * @returns {Promise<{
 *   success: boolean,
 *   postId?: string,
 *   anaellaPostId?: string,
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
  const { anaellaApiKey, channelId } = credentials || {};

  if (!anaellaApiKey || !channelId) {
    return {
      success: false,
      error:
        'Missing Anaella API Key or YouTube Channel ID. Please reconnect your YouTube account in Platforms.',
    };
  }

  if (!mediaUrl) {
    return {
      success: false,
      error: 'YouTube requires a video file URL. Text-only or image-only posts are not supported.',
    };
  }

  // Flexible argument handling for legacy positional signatures
  let opts = options || {};
  let resolvedDescription = description;
  let resolvedThumbnail = thumbnailUrl;

  if (typeof description === 'object' && description !== null && !Array.isArray(description)) {
    opts = description;
    resolvedDescription = null;
    resolvedThumbnail = null;
  } else if (typeof thumbnailUrl === 'object' && thumbnailUrl !== null && !Array.isArray(thumbnailUrl)) {
    opts = thumbnailUrl;
    resolvedThumbnail = null;
  }

  // Handle callers that pass MIME type as 4th argument (e.g. 'video/mp4')
  if (
    typeof resolvedDescription === 'string' &&
    (resolvedDescription.includes('/') || resolvedDescription === 'video/mp4')
  ) {
    resolvedDescription = null;
  }

  const {
    publishAt = null,
    when = null,
    privacyStatus = null,
    tags = null,
    categoryId = null,
    madeForKids = undefined,
    aiGenerated = undefined,
  } = opts;

  const rawPrivacy = String(privacyStatus || 'public').toLowerCase().trim();
  const finalPrivacy = VALID_PRIVACY_STATUSES.has(rawPrivacy) ? rawPrivacy : 'public';

  let whenValue = when || 'now';
  let scheduledIso = null;

  if (!when && publishAt) {
    const pubDate = new Date(publishAt);
    if (isNaN(pubDate.getTime())) {
      return {
        success: false,
        error: 'Invalid scheduled publishAt date for YouTube.',
      };
    }
    scheduledIso = pubDate.toISOString();
    whenValue = scheduledIso;
  } else if (when && when !== 'now' && when !== 'draft') {
    const pubDate = new Date(when);
    if (!isNaN(pubDate.getTime())) {
      scheduledIso = pubDate.toISOString();
      whenValue = scheduledIso;
    }
  }

  const snippetTitle = (titleOrCaption || 'PostHive Upload').trim().slice(0, 100);
  const snippetDescription = (
    typeof resolvedDescription === 'string' && resolvedDescription.trim()
      ? resolvedDescription
      : titleOrCaption || ''
  ).trim();

  const resolvedTags = normalizeTags(tags);

  const youtubeSettings = {
    title: snippetTitle,
    privacyStatus: finalPrivacy,
    ...(resolvedTags.length > 0 ? { tags: resolvedTags } : {}),
    ...(categoryId ? { categoryId: String(categoryId).trim() } : {}),
    ...(typeof madeForKids === 'boolean' ? { madeForKids } : {}),
    ...(typeof aiGenerated === 'boolean' ? { aiGenerated } : {}),
    ...(resolvedThumbnail ? { thumbnailUrl: String(resolvedThumbnail).trim() } : {}),
  };

  const payload = {
    channels: [channelId],
    when: whenValue,
    text: snippetDescription,
    media: [{ url: mediaUrl }],
    settings: {
      [channelId]: {
        youtube: youtubeSettings,
      },
    },
  };

  try {
    console.log(
      `[YouTube via Anaella] Creating post for channel ${channelId} (when: ${whenValue}, privacy: ${finalPrivacy})...`
    );

    const data = await createAnaellaPost(anaellaApiKey, payload);
    const channelResult =
      data?.channels?.find((c) => c.accountId === channelId) || data?.channels?.[0] || null;

    if (channelResult?.status === 'failed' || channelResult?.failureReason) {
      return {
        success: false,
        anaellaPostId: data?.id || null,
        error: channelResult?.failureReason || 'Anaella failed to publish the video to YouTube.',
      };
    }

    const isScheduled = Boolean(scheduledIso) || channelResult?.status === 'scheduled';

    return {
      success: true,
      postId: data.id,
      anaellaPostId: data.id,
      channelId,
      youtubeUrl: channelResult?.url || null,
      status: channelResult?.status || data.status,
      privacyStatus: finalPrivacy,
      scheduledOnYouTube: isScheduled,
      scheduledAt: data.scheduledAt || scheduledIso,
      note: isScheduled
        ? 'Scheduled via Anaella. It will be published automatically at the scheduled time.'
        : 'Submitted to YouTube via Anaella. Video processing/publishing runs asynchronously.',
    };
  } catch (err) {
    console.error('[YouTube via Anaella] Post error:', err);
    return {
      success: false,
      error: err.message || 'Failed to upload to YouTube via Anaella',
    };
  }
}
