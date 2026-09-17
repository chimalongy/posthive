// PostHive — TikTok poster via Buffer GraphQL API
// Documentation: https://developers.buffer.com/

import { bufferGraphQL } from '@/lib/buffer';

/**
 * Publish a video or image post to TikTok via Buffer
 *
 * @param {object} credentials - Stored platform credentials
 * @param {string} credentials.bufferApiKey - User's Buffer API key
 * @param {string} credentials.channelId - Target TikTok Channel ID in Buffer
 * @param {string|null} mediaUrl - Public URL of the media file
 * @param {string} caption - Post caption / text
 * @param {string} [mediaType] - MIME type of the media (e.g. video/mp4, image/jpeg)
 * @returns {Promise<{ success: boolean, postId?: string, error?: string }>}
 */
export async function postToTikTok(credentials, mediaUrl, caption, mediaType) {
  const { bufferApiKey, channelId } = credentials || {};

  if (!bufferApiKey || !channelId) {
    return {
      success: false,
      error: 'Missing Buffer API Key or TikTok Channel ID. Please reconnect your TikTok account in Settings.',
    };
  }

  if (!mediaUrl) {
    return {
      success: false,
      error: 'TikTok requires a media asset (video or image). Text-only posts are not supported.',
    };
  }

  try {
    const isVideo =
      mediaType?.startsWith('video/') ||
      /\.(mp4|mov|avi|webm)($|\?)/i.test(mediaUrl);

    // Build the createPost GraphQL input
    const input = {
      text: caption || '',
      channelId,
      schedulingType: 'automatic',
      mode: 'shareNow',
    };

    if (isVideo) {
      input.assets = [
        {
          video: {
            url: mediaUrl,
          },
        },
      ];
    } else {
      input.assets = [
        {
          image: {
            url: mediaUrl,
          },
        },
      ];
    }

    const mutation = `
      mutation CreateTikTokPost($input: CreatePostInput!) {
        createPost(input: $input) {
          ... on PostActionSuccess {
            post {
              id
              text
              status
            }
          }
          ... on MutationError {
            message
          }
        }
      }
    `;

    console.log(`[TikTok via Buffer] Publishing post to channel ${channelId}...`);
    const data = await bufferGraphQL(bufferApiKey, mutation, { input });

    const result = data?.createPost;

    if (!result) {
      return {
        success: false,
        error: 'No response returned from Buffer createPost mutation.',
      };
    }

    // Check for MutationError
    if (result.message) {
      return {
        success: false,
        error: `Buffer error: ${result.message}`,
      };
    }

    // Success
    if (result.post?.id) {
      console.log(`[TikTok via Buffer] Post created successfully with ID: ${result.post.id}`);
      return {
        success: true,
        postId: result.post.id,
      };
    }

    return {
      success: false,
      error: 'Unexpected Buffer API response format.',
    };

  } catch (err) {
    console.error('[TikTok via Buffer] Post error:', err);
    return {
      success: false,
      error: err.message || 'Failed to publish to TikTok via Buffer',
    };
  }
}
