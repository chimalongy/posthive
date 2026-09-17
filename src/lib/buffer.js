/**
 * PostHive — Buffer GraphQL API Helper
 * Documentation: https://developers.buffer.com/
 */

const BUFFER_API_ENDPOINT = 'https://api.buffer.com';

/**
 * Executes a GraphQL query/mutation against the Buffer API
 * @param {string} apiKey - Buffer personal API key
 * @param {string} query - GraphQL query or mutation string
 * @param {object} [variables] - GraphQL variables
 * @returns {Promise<any>} Response data
 */
export async function bufferGraphQL(apiKey, query, variables = {}) {
  if (!apiKey) {
    throw new Error('Missing Buffer API key');
  }

  const response = await fetch(BUFFER_API_ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey.trim()}`,
    },
    body: JSON.stringify({ query, variables }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    let parsedMsg;
    try {
      const parsed = JSON.parse(errorText);
      parsedMsg = parsed.message || parsed.error || parsed.errors?.[0]?.message;
    } catch {
      // not JSON
    }
    throw new Error(parsedMsg || `Buffer API request failed (${response.status}): ${errorText}`);
  }

  const json = await response.json();

  if (json.errors && json.errors.length > 0) {
    const errMsg = json.errors.map((e) => e.message).join('; ');
    throw new Error(`Buffer GraphQL error: ${errMsg}`);
  }

  return json.data;
}

/**
 * Fetches all organizations and channels for a Buffer account
 * @param {string} apiKey - Buffer personal API key
 * @returns {Promise<{ organizations: Array<{ id: string, name: string }>, channels: Array<any> }>}
 */
export async function getBufferAccountChannels(apiKey) {
  // 1. Fetch organizations
  const orgsQuery = `
    query GetOrganizations {
      account {
        organizations {
          id
          name
        }
      }
    }
  `;

  const orgData = await bufferGraphQL(apiKey, orgsQuery);
  const organizations = orgData?.account?.organizations || [];

  if (organizations.length === 0) {
    throw new Error('No organizations found in your Buffer account.');
  }

  // 2. Fetch channels across all organizations
  const channelsQuery = `
    query GetChannels($organizationId: OrganizationId!) {
      channels(input: { organizationId: $organizationId }) {
        id
        name
        displayName
        service
        avatar
      }
    }
  `;

  const allChannels = [];

  for (const org of organizations) {
    try {
      const channelData = await bufferGraphQL(apiKey, channelsQuery, {
        organizationId: org.id,
      });
      const orgChannels = (channelData?.channels || []).map((ch) => ({
        ...ch,
        organizationId: org.id,
        organizationName: org.name,
      }));
      allChannels.push(...orgChannels);
    } catch (err) {
      console.warn(`[Buffer] Failed to fetch channels for org ${org.id}:`, err.message);
    }
  }

  return { organizations, channels: allChannels };
}

/**
 * Find the connected TikTok channel for a given Buffer API key
 * @param {string} apiKey - Buffer API key
 * @param {string} [preferredChannelId] - Optional specific channel ID
 * @returns {Promise<{ channel: any, organizationId: string }>}
 */
export async function findTikTokChannel(apiKey, preferredChannelId = null) {
  const { organizations, channels } = await getBufferAccountChannels(apiKey);

  const tikTokChannels = channels.filter(
    (c) => c.service?.toLowerCase() === 'tiktok'
  );

  if (tikTokChannels.length === 0) {
    throw new Error(
      'No TikTok channel found in your Buffer account. Please make sure you have connected your TikTok account inside Buffer (at publish.buffer.com), then try again.'
    );
  }

  let selectedChannel = tikTokChannels[0];
  if (preferredChannelId) {
    const matched = tikTokChannels.find((c) => c.id === preferredChannelId);
    if (matched) selectedChannel = matched;
  }

  return {
    channel: selectedChannel,
    organizationId: selectedChannel.organizationId || organizations[0]?.id,
  };
}
