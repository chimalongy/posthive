import { Client } from '@upstash/qstash';

if (!process.env.QSTASH_TOKEN) {
  console.warn('[QStash] QSTASH_TOKEN is not set. Scheduled posting will not work.');
}

export const qstashClient = new Client({
  token: process.env.QSTASH_TOKEN || '',
});

export function getScheduledPostCallbackUrl() {
  if (!process.env.QSTASH_TOKEN) {
    throw new Error('QSTASH_TOKEN is required to schedule posts.');
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL;
  if (!appUrl) {
    throw new Error('NEXT_PUBLIC_APP_URL must be set to your publicly reachable app URL to schedule posts.');
  }

  let url;
  try {
    url = new URL(appUrl);
  } catch {
    throw new Error('NEXT_PUBLIC_APP_URL must be a valid absolute URL.');
  }

  const isLocalhost = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && isLocalhost)) {
    throw new Error('NEXT_PUBLIC_APP_URL must use HTTPS except for localhost development.');
  }

  return `${url.origin}/api/post-scheduled`;
}
