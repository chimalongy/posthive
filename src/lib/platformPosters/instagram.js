/**
 * Instagram Graph API Poster
 * Uses the latest v22.0 endpoints for Business/Creator accounts.
 * Implements proper container status polling for video/reel uploads.
 */

const API_VERSION = 'v22.0';
const GRAPH_API = `https://graph.facebook.com/${API_VERSION}`;

async function pollContainerStatus(pageAccessToken, creationId, timeoutMs = 120000) {
  const start = Date.now();
  const interval = 3000;

  while (Date.now() - start < timeoutMs) {
    const res = await fetch(`${GRAPH_API}/${creationId}?fields=status_code&access_token=${pageAccessToken}`);
    const data = await res.json();

    if (!res.ok && data.error) {
      throw new Error(data.error.message || 'Instagram container status check failed');
    }

    const status = data.status_code;
    console.log(`Instagram container ${creationId} status: ${status}`);

    if (status === 'FINISHED') {
      return true;
    }
    if (status === 'ERROR') {
      throw new Error('Instagram media processing failed');
    }
    if (status === 'IN_PROGRESS' || status === 'PENDING') {
      await new Promise(r => setTimeout(r, interval));
      continue;
    }
    // Unknown status, wait and retry
    await new Promise(r => setTimeout(r, interval));
  }

  throw new Error('Instagram media processing timed out. The container did not finish within the expected time.');
}

async function refreshInstagramToken(credentials) {
  const { appId, appSecret, accessToken, pageId, token_expires_at } = credentials;

  // If no appId/appSecret stored, cannot refresh (e.g. manually connected, not via FB OAuth)
  if (!appId || !appSecret || !accessToken || !pageId) {
    return { credentials, updated: false };
  }

  // Only refresh if token is within 7 days of expiry (or already expired)
  if (token_expires_at && Date.now() < token_expires_at - 604800000) {
    return { credentials, updated: false };
  }

  try {
    const url = `https://graph.facebook.com/${API_VERSION}/oauth/access_token?grant_type=fb_exchange_token&client_id=${appId}&client_secret=${appSecret}&fb_exchange_token=${accessToken}`;
    const res = await fetch(url);
    const data = await res.json();

    if (!res.ok || !data.access_token) {
      throw new Error(data.error?.message || 'Instagram token exchange failed');
    }

    const newUserToken = data.access_token;

    // Fetch fresh page access token
    const pageUrl = `https://graph.facebook.com/${API_VERSION}/${pageId}?fields=access_token&access_token=${newUserToken}`;
    const pageRes = await fetch(pageUrl);
    const pageData = await pageRes.json();

    if (!pageRes.ok || !pageData.access_token) {
      throw new Error(pageData.error?.message || 'Instagram page token refresh failed');
    }

    const updatedCredentials = {
      ...credentials,
      accessToken: newUserToken,
      pageAccessToken: pageData.access_token,
      token_expires_at: Date.now() + 5184000000,
    };

    return { credentials: updatedCredentials, updated: true };
  } catch (err) {
    console.warn('Instagram token refresh warning:', err.message);
    return { credentials, updated: false };
  }
}

export async function postToInstagram(credentials, mediaUrl, caption, isVideo, mediaType) {
  if (!mediaUrl) {
    return { success: false, error: 'Instagram posts require an image or video. Text-only posts are not supported.' };
  }

  // Attempt token refresh if credentials allow it
  const refreshResult = await refreshInstagramToken(credentials);
  const currentCreds = refreshResult.credentials;
  let updatedTokens = null;
  if (refreshResult.updated) {
    updatedTokens = {
      accessToken: currentCreds.accessToken,
      pageAccessToken: currentCreds.pageAccessToken,
      token_expires_at: currentCreds.token_expires_at,
    };
  }

  const { igBusinessAccountId, pageAccessToken } = currentCreds;

  if (!igBusinessAccountId || !pageAccessToken) {
    return { success: false, error: 'Missing Instagram Business Account ID or Page Access Token. Connect Facebook first to auto-link Instagram.', updatedTokens };
  }

  try {
    console.log(`Posting to Instagram Business Account ${igBusinessAccountId} (${isVideo || mediaType === 'video' ? 'video/reel' : 'image'})...`);

    let creationId;

    if (isVideo || mediaType === 'video') {
      // Step 1: Create video container
      const createRes = await fetch(`${GRAPH_API}/${igBusinessAccountId}/media`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          media_type: 'REELS',
          video_url: mediaUrl,
          caption,
          access_token: pageAccessToken,
        }),
      });

      const createData = await createRes.json();
      if (!createRes.ok || !createData.id) {
        return { success: false, error: createData.error?.message || 'Instagram media container creation failed', updatedTokens };
      }

      creationId = createData.id;

      // Step 2: Poll container status
      try {
        await pollContainerStatus(pageAccessToken, creationId);
      } catch (pollErr) {
        return { success: false, error: pollErr.message || 'Instagram video processing failed', updatedTokens };
      }
    } else {
      // Image: create container
      const createRes = await fetch(`${GRAPH_API}/${igBusinessAccountId}/media`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          image_url: mediaUrl,
          caption,
          access_token: pageAccessToken,
        }),
      });

      const createData = await createRes.json();
      if (!createRes.ok || !createData.id) {
        return { success: false, error: createData.error?.message || 'Instagram media container creation failed', updatedTokens };
      }

      creationId = createData.id;
      // Image containers are ready to publish immediately. No polling required.
    }

    // Step 3: Publish
    const publishRes = await fetch(`${GRAPH_API}/${igBusinessAccountId}/media_publish`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        creation_id: creationId,
        access_token: pageAccessToken,
      }),
    });

    const publishData = await publishRes.json();
    if (!publishRes.ok || !publishData.id) {
      return { success: false, error: publishData.error?.message || 'Instagram publishing failed', updatedTokens };
    }

    return { success: true, postId: publishData.id, updatedTokens };
  } catch (err) {
    console.error('Instagram Poster Exception:', err);
    return { success: false, error: err.message || 'Instagram API error', updatedTokens };
  }
}
