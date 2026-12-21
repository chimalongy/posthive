function getDispatcherUrl(appUrl) {
  const url = new URL(appUrl);
  if (url.protocol !== 'https:') {
    throw new Error('APP_URL must use HTTPS.');
  }
  return new URL('/api/internal/dispatch-scheduled', url).toString();
}

async function dispatchSchedules(env) {
  if (!env.APP_URL) throw new Error('APP_URL is not configured.');
  if (!env.POSTHIVE_DISPATCHER_SECRET) {
    throw new Error('POSTHIVE_DISPATCHER_SECRET Worker secret is not configured.');
  }

  const response = await fetch(getDispatcherUrl(env.APP_URL), {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.POSTHIVE_DISPATCHER_SECRET}`,
      'Content-Type': 'application/json',
    },
  });
  const responseBody = await response.text();

  if (!response.ok) {
    throw new Error(
      `PostHive dispatcher returned HTTP ${response.status}: ${responseBody}`
    );
  }

  console.log('[schedule-dispatcher] PostHive response:', responseBody);
}

const worker = {
  async scheduled(_controller, env, ctx) {
    ctx.waitUntil(
      dispatchSchedules(env).catch((error) => {
        console.error('[schedule-dispatcher] Cron run failed:', error);
      })
    );
  },
};

export default worker;
