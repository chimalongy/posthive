/**
 * PostHive — Anaella API Helper
 * Documentation: https://api.anaella.com/swagger
 */

export const ANAELLA_API_BASE = 'https://api.anaella.com';

/**
 * Execute an HTTP request against the Anaella v1 REST API.
 *
 * @param {string} apiKey - Anaella API key (ana_...)
 * @param {string} path - API path starting with /v1/...
 * @param {object} [options]
 * @param {string} [options.method='GET']
 * @param {object} [options.body]
 * @returns {Promise<any>}
 */
export async function anaellaRequest(apiKey, path, { method = 'GET', body } = {}) {
  if (!apiKey || !String(apiKey).trim()) {
    throw new Error('Missing Anaella API key');
  }

  const headers = {
    Authorization: `Bearer ${String(apiKey).trim()}`,
  };

  const fetchOptions = {
    method,
    headers,
  };

  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    fetchOptions.body = JSON.stringify(body);
  }

  const response = await fetch(`${ANAELLA_API_BASE}${path}`, fetchOptions);
  const rawText = await response.text();

  let json = null;
  if (rawText) {
    try {
      json = JSON.parse(rawText);
    } catch {
      json = null;
    }
  }

  if (!response.ok || json?.error === true) {
    const errMessage =
      json?.message ||
      json?.error?.message ||
      (typeof json?.error === 'string' ? json.error : null) ||
      `Anaella API request failed (${response.status}): ${rawText || response.statusText}`;

    const err = new Error(errMessage);
    err.status = response.status;
    err.code = json?.code ?? null;
    err.data = json?.data ?? null;
    throw err;
  }

  return json;
}

/**
 * List connected YouTube channels in the Anaella workspace.
 *
 * @param {string} apiKey
 * @param {string|null} [externalUserId]
 * @returns {Promise<Array<any>>}
 */
export async function getAnaellaYouTubeChannels(apiKey, externalUserId = null) {
  const params = new URLSearchParams({ platform: 'youtube' });
  if (externalUserId) {
    params.set('externalUserId', externalUserId);
  }

  const channels = await anaellaRequest(apiKey, `/v1/channels?${params.toString()}`);
  if (!Array.isArray(channels)) {
    return [];
  }

  return channels.filter((ch) => ch.platform === 'youtube');
}

/**
 * Find a publish-ready YouTube channel for the given Anaella API key.
 *
 * @param {string} apiKey
 * @param {string|null} [preferredChannelId]
 * @param {string|null} [externalUserId]
 * @returns {Promise<any>}
 */
export async function findAnaellaYouTubeChannel(
  apiKey,
  preferredChannelId = null,
  externalUserId = null
) {
  const channels = await getAnaellaYouTubeChannels(apiKey, externalUserId);

  if (channels.length === 0) {
    const err = new Error(
      'No YouTube channel found in your Anaella workspace. Connect your YouTube channel in Anaella first, then try again.'
    );
    err.code = 'CHANNEL_NOT_FOUND';
    throw err;
  }

  let selected = null;
  if (preferredChannelId) {
    selected = channels.find((c) => c.id === preferredChannelId);
    if (!selected) {
      throw new Error(
        `YouTube channel "${preferredChannelId}" was not found in your Anaella workspace.`
      );
    }
  } else {
    selected =
      channels.find(
        (c) =>
          c.active !== false &&
          c.status === 'active' &&
          (!Array.isArray(c.features) || c.features.includes('publish'))
      ) || channels[0];
  }

  if (selected.status === 'needs_reconnect') {
    const err = new Error(
      `Your YouTube channel "${selected.name}" needs to be reconnected in Anaella.`
    );
    err.code = 'NEEDS_RECONNECT';
    err.channel = selected;
    throw err;
  }

  if (Array.isArray(selected.features) && !selected.features.includes('publish')) {
    throw new Error(
      `Anaella channel "${selected.name}" does not have the "publish" feature enabled.`
    );
  }

  return selected;
}

/**
 * Create a hosted Anaella Connect session URL so the user can link or reconnect
 * a YouTube channel without configuring Google OAuth credentials in PostHive.
 *
 * @param {string} apiKey
 * @param {object} opts
 * @param {string} opts.returnUrl
 * @param {string} [opts.channelId] - Provide to reconnect an existing channel
 * @param {string} [opts.externalUserId]
 * @param {string} [opts.appName]
 * @returns {Promise<{ url: string, expiresAt: string }>}
 */
export async function createAnaellaConnectSession(
  apiKey,
  { returnUrl, channelId = null, externalUserId = null, appName = 'PostHive' }
) {
  const body = channelId
    ? {
        channelId,
        returnUrl,
        ...(appName ? { appName } : {}),
      }
    : {
        platform: 'youtube',
        returnUrl,
        ...(externalUserId ? { externalUserId } : {}),
        ...(appName ? { appName } : {}),
      };

  return await anaellaRequest(apiKey, '/v1/connect/sessions', {
    method: 'POST',
    body,
  });
}

/**
 * Create / schedule / publish a post via Anaella POST /v1/posts.
 *
 * @param {string} apiKey
 * @param {object} payload
 * @returns {Promise<any>}
 */
export async function createAnaellaPost(apiKey, payload) {
  return await anaellaRequest(apiKey, '/v1/posts', {
    method: 'POST',
    body: payload,
  });
}

/**
 * Fetch a post's current status from Anaella GET /v1/posts/:id.
 *
 * @param {string} apiKey
 * @param {string} postId
 * @returns {Promise<any>}
 */
export async function getAnaellaPost(apiKey, postId) {
  return await anaellaRequest(apiKey, `/v1/posts/${encodeURIComponent(postId)}`);
}

/**
 * Cancel/delete a draft, failed, or scheduled post in Anaella DELETE /v1/posts/:id.
 *
 * @param {string} apiKey
 * @param {string} postId
 * @returns {Promise<{ success: boolean }>}
 */
export async function deleteAnaellaPost(apiKey, postId) {
  return await anaellaRequest(apiKey, `/v1/posts/${encodeURIComponent(postId)}`, {
    method: 'DELETE',
  });
}
