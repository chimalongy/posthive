# Cloudflare long-range schedule dispatcher

This Worker runs daily at 00:00 UTC and calls PostHive's authenticated
dispatcher endpoint. The endpoint finds scheduled posts that do not yet have a
QStash message and are within 6 days 23 hours of their scheduled time, then
asks QStash to deliver each post at its stored `scheduled_at` timestamp. The
one-hour buffer keeps messages under QStash Free's seven-day maximum delay.

PostHive continues to enqueue posts scheduled within seven days immediately.
Posts scheduled farther ahead remain in the database until this Worker queues
them. The PostHive application must have
`CLOUDFLARE_SCHEDULE_DISPATCH_ENABLED=true` configured before accepting
long-range schedules. The Worker does not access the database directly; it
uses the app endpoint so database credentials remain in PostHive.

## Setup

1. Confirm `APP_URL` in `wrangler.toml` is the public HTTPS origin of PostHive
   and matches `NEXT_PUBLIC_APP_URL` in the PostHive app environment.
2. Generate a random secret of at least 32 bytes and set it as a Worker secret:

   ```powershell
   npx wrangler secret put POSTHIVE_DISPATCHER_SECRET --config cloudflare/wrangler.toml
   ```

3. Set the same value as `CLOUDFLARE_DISPATCHER_SECRET` in the PostHive app
   environment. Ensure `QSTASH_TOKEN` is configured there as well.
4. Deploy the Worker:

   ```powershell
   npx wrangler deploy --config cloudflare/wrangler.toml
   ```

5. After deployment, set `CLOUDFLARE_SCHEDULE_DISPATCH_ENABLED=true` in the
   PostHive app's environment and redeploy the app.

Do not put the shared secret in `wrangler.toml`; it is stored as a Worker
secret. PostHive uses its existing database connection and QStash token to
query and enqueue the posts.

This extends the scheduling horizon, not QStash's free daily message quota.
Each scheduled post and delivery retry still counts against QStash usage.

Posts awaiting the daily dispatcher remain `scheduled` with a null
`qstash_message_id`. The Worker updates the message ID after successfully
publishing to QStash. Failed enqueue attempts are logged and retried on the
next daily run.
