/**
 * PostHive — Bluesky poster
 *
 * Auth: AT Protocol App Passwords (no OAuth required for simple posting)
 * Blob upload: POST /xrpc/com.atproto.repo.uploadBlob
 * Post create: POST /xrpc/com.atproto.repo.createRecord
 */

/**
 * Creates a new Bluesky session using the provided credentials.
 *
 * @param {string} identifier Bluesky handle or email
 * @param {string} password App Password
 * @returns {Promise<object>} Session data containing tokens
 */
async function createSession(identifier, password) {
  const res = await fetch('https://bsky.social/xrpc/com.atproto.server.createSession', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier, password }),
  });

  const data = await res.json();
  if (!res.ok) {
    const msg = data.message ?? JSON.stringify(data);
    throw new Error(`Bluesky login failed: ${msg}`);
  }

  return {
    did: data.did,
    handle: data.handle,
    accessJwt: data.accessJwt,
    refreshJwt: data.refreshJwt,
  };
}

/**
 * Uploads a media file (image) as a blob to the AT Protocol repository.
 *
 * @param {string} accessJwt
 * @param {ArrayBuffer} mediaBuffer
 * @param {string} mimeType
 * @returns {Promise<object>} The uploaded blob reference object
 */
async function uploadBlob(accessJwt, mediaBuffer, mimeType) {
  const res = await fetch('https://bsky.social/xrpc/com.atproto.repo.uploadBlob', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessJwt}`,
      'Content-Type': mimeType,
    },
    body: mediaBuffer,
  });

  const data = await res.json();
  if (!res.ok) {
    const msg = data.message ?? JSON.stringify(data);
    throw new Error(`Bluesky blob upload failed: ${msg}`);
  }

  return data.blob;
}

/**
 * Post content to Bluesky.
 *
 * @param {object} credentials
 * @param {string} credentials.identifier Bluesky handle/email
 * @param {string} credentials.password App Password
 * @param {object} [credentials.session] Optional cached session tokens
 * @param {string|null} mediaUrl Signed Supabase Storage URL
 * @param {string} caption Post text
 * @param {boolean} [isVideo] True if media is video
 * @param {string} [mimeType] MIME type of the media
 *
 * @returns {Promise<{success: boolean, postId?: string, updatedTokens?: object, error?: string}>}
 */
export async function postToBluesky(credentials, mediaUrl, caption, isVideo = false, mimeType = 'image/jpeg') {
  const { identifier, password, session } = credentials;

  if (!identifier || !password) {
    return {
      success: false,
      error: 'Missing Bluesky identifier or password. Please reconnect your account.',
    };
  }

  if (isVideo) {
    return {
      success: false,
      error: 'Video posting is not supported on Bluesky yet. Only images and text are supported.',
    };
  }

  let activeSession = session;
  let updatedTokens = null;

  try {
    // 1. Ensure we have a session
    if (!activeSession || !activeSession.accessJwt) {
      activeSession = await createSession(identifier, password);
      updatedTokens = { session: activeSession };
    }

    // Define a helper to execute requests and retry once on auth failure
    const runWithSessionRetry = async (apiCallFn) => {
      try {
        return await apiCallFn(activeSession.accessJwt, activeSession.did);
      } catch (err) {
        // If it looks like an auth token expiration (400 or 401), try logging in again
        if (err.message.includes('ExpiredToken') || err.message.includes('AuthenticationRequired') || err.message.includes('jwt expired') || err.message.includes('Failed to verify JWT')) {
          console.log('[Bluesky Poster] Access token expired, attempting session renewal...');
          activeSession = await createSession(identifier, password);
          updatedTokens = { session: activeSession };
          return await apiCallFn(activeSession.accessJwt, activeSession.did);
        }
        throw err;
      }
    };

    // 2. Upload media if present
    let mediaBlobRef = null;
    if (mediaUrl) {
      const mediaRes = await fetch(mediaUrl);
      if (!mediaRes.ok) {
        throw new Error(`Failed to download media from storage (${mediaRes.status})`);
      }
      const mediaBuffer = await mediaRes.arrayBuffer();

      mediaBlobRef = await runWithSessionRetry(async (jwt) => {
        return await uploadBlob(jwt, mediaBuffer, mimeType || 'image/jpeg');
      });
    }

    // 3. Create post record
    const postResult = await runWithSessionRetry(async (jwt, did) => {
      const payload = {
        repo: did,
        collection: 'app.bsky.feed.post',
        record: {
          text: caption || '',
          createdAt: new Date().toISOString(),
        },
      };

      if (mediaBlobRef) {
        payload.record.embed = {
          $type: 'app.bsky.embed.images',
          images: [
            {
              alt: caption || '',
              image: mediaBlobRef,
            },
          ],
        };
      }

      const res = await fetch('https://bsky.social/xrpc/com.atproto.repo.createRecord', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${jwt}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        const msg = data.message ?? JSON.stringify(data);
        throw new Error(msg);
      }

      return data;
    });

    return {
      success: true,
      postId: postResult.uri,
      ...(updatedTokens ? { updatedTokens } : {}),
    };

  } catch (err) {
    console.error('[Bluesky Poster] Error posting:', err);
    return {
      success: false,
      error: err.message ?? 'Unexpected Bluesky API error',
      ...(updatedTokens ? { updatedTokens } : {}),
    };
  }
}
