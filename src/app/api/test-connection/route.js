import { query } from '@/lib/db';
import { authenticateApiKey, apiJsonResponse } from '@/lib/apiKeyAuth';

async function handleTestConnection(request) {
  const auth = await authenticateApiKey(request);

  if (auth.error) {
    return apiJsonResponse({ connected: false, error: auth.error }, auth.status);
  }

  const platformsRes = await query(
    `SELECT platform, connected_at
     FROM connected_platforms
     WHERE user_id = $1 AND is_active = TRUE
     ORDER BY platform`,
    [auth.userId]
  );

  const platforms = platformsRes.rows.map((row) => row.platform);

  return apiJsonResponse({
    connected: true,
    message: 'API key is valid and authenticated with PostHive.',
    key: {
      name: auth.keyName,
      prefix: auth.keyPrefix,
    },
    account: {
      connectedPlatformCount: platforms.length,
      connectedPlatforms: platforms,
    },
    checkedAt: new Date().toISOString(),
  });
}

/** Verify API key and list active connected platforms (no post created). */
export async function GET(request) {
  try {
    return await handleTestConnection(request);
  } catch (err) {
    console.error('Test Connection GET Error:', err);
    return apiJsonResponse(
      { connected: false, error: err.message || 'Internal Server Error' },
      500
    );
  }
}

export async function POST(request) {
  try {
    return await handleTestConnection(request);
  } catch (err) {
    console.error('Test Connection POST Error:', err);
    return apiJsonResponse(
      { connected: false, error: err.message || 'Internal Server Error' },
      500
    );
  }
}
