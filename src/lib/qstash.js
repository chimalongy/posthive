import { Client } from '@upstash/qstash';

if (!process.env.QSTASH_TOKEN) {
  console.warn('[QStash] QSTASH_TOKEN is not set. Scheduled posting will not work.');
}

export const qstashClient = new Client({
  token: process.env.QSTASH_TOKEN || '',
});
