/**
 * PostHive — Mastodon poster
 *
 * Auth: OAuth 2.0 Access Token (specific to user's instance)
 * Media upload: POST /api/v2/media
 * Status post:  POST /api/v1/statuses
 */

/**
 * Uploads a media file (image/video) to the user's Mastodon instance.
 *
 * @param {string} instanceUrl The normalized instance URL (e.g. https://mastodon.social)
 * @param {string} accessToken OAuth access token
 * @param {ArrayBuffer} buffer File data
 * @param {string} mimeType File MIME type
 * @returns {Promise<string>} The uploaded media ID
 */
async function uploadMastodonMedia(instanceUrl, accessToken, buffer, mimeType) {
  const uploadUrl = `${instanceUrl}/api/v2/media`;

  const blob = new Blob([buffer], { type: mimeType });
  const formData = new FormData();
  formData.append('file', blob);

  const res = await fetch(uploadUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
    body: formData,
  });

  if (!res.ok) {
    // If api/v2/media is not supported (legacy instances), fallback to api/v1/media
    if (res.status === 404) {
      const fallbackUrl = `${instanceUrl}/api/v1/media`;
      const fallbackRes = await fetch(fallbackUrl, {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}` },
        body: formData,
      });
      if (!fallbackRes.ok) {
        const errText = await fallbackRes.text();
        throw new Error(`Mastodon media upload failed (v1 fallback): ${errText}`);
      }
      const data = await fallbackRes.json();
      return data.id;
    }

    const errText = await res.text();
    throw new Error(`Mastodon media upload failed (${res.status}): ${errText}`);
  }

  let mediaData = await res.json();
  const mediaId = mediaData.id;

  // Mastodon uploads can be asynchronous (returns 202 Accepted)
  // Especially for videos or large images, we must poll until the processing finishes and a URL is assigned
  if (res.status === 202 || mediaData.url === null || mediaData.url === undefined) {
    let finished = false;
    let attempts = 0;
    const maxAttempts = 30; // Max 60 seconds

    while (!finished && attempts < maxAttempts) {
      attempts++;
      await new Promise((r) => setTimeout(r, 2000));

      const statusRes = await fetch(`${instanceUrl}/api/v1/media/${mediaId}`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });

      if (statusRes.ok) {
        mediaData = await statusRes.json();
        // If url is present, processing is complete
        if (mediaData.url) {
          finished = true;
        }
      } else {
        throw new Error(`Mastodon media processing check failed with status ${statusRes.status}`);
      }
    }

    if (!finished) {
      throw new Error('Mastodon media processing timed out.');
    }
  }

  return mediaId;
}

/**
 * Post status and media to Mastodon.
 *
 * @param {object} credentials
 * @param {string} credentials.instanceUrl Mastodon server URL (e.g. https://mastodon.social)
 * @param {string} credentials.accessToken User OAuth access token
 * @param {string|null} mediaUrl Signed Supabase Storage URL
 * @param {string} caption Post text
 * @param {boolean} [isVideo] True if media is video
 * @param {string} [mimeType] MIME type of the media
 *
 * @returns {Promise<{success: boolean, postId?: string, error?: string}>}
 */
export async function postToMastodon(credentials, mediaUrl, caption, isVideo = false, mimeType = 'image/jpeg') {
  const { instanceUrl, accessToken } = credentials;

  if (!instanceUrl || !accessToken) {
    return {
      success: false,
      error: 'Missing Mastodon connection credentials (instance URL or Access Token). Please reconnect.',
    };
  }

  try {
    // 1. Upload media if present
    let mediaId = null;
    if (mediaUrl) {
      const mediaRes = await fetch(mediaUrl);
      if (!mediaRes.ok) {
        throw new Error(`Failed to download media from storage (${mediaRes.status})`);
      }
      const mediaBuffer = await mediaRes.arrayBuffer();
      mediaId = await uploadMastodonMedia(instanceUrl, accessToken, mediaBuffer, mimeType);
    }

    // 2. Publish post status
    const postUrl = `${instanceUrl}/api/v1/statuses`;
    const payload = {
      status: caption || '',
      media_ids: mediaId ? [mediaId] : [],
    };

    const res = await fetch(postUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const postData = await res.json();

    if (!res.ok) {
      const errMsg = postData.error ?? JSON.stringify(postData);
      throw new Error(`Mastodon posting failed: ${errMsg}`);
    }

    return {
      success: true,
      postId: String(postData.id || postData.url),
    };

  } catch (err) {
    console.error('[Mastodon Poster] Error posting:', err);
    return {
      success: false,
      error: err.message ?? 'Unexpected Mastodon API error',
    };
  }
}
