# PostHive API Documentation

PostHive exposes a public REST API that lets you publish content to any connected social media platform programmatically — from your own apps, scripts, or automation tools.

---

## Base URL

```
https://your-posthive-domain.com
```

Replace `your-posthive-domain.com` with the domain where your PostHive instance is deployed, or `http://localhost:3000` for local development.

---

## Authentication

All API endpoints require a **PostHive API Key** sent as a Bearer token.

```
Authorization: Bearer ph_live_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
```

> **Generating an API Key**  
> Log in to your PostHive dashboard → **Settings** → **API Keys** → **Create New Key**.  
> The raw key is shown **only once** — copy it immediately and store it securely.

Alternatively, the key can be passed via the `x-api-key` header:

```
x-api-key: ph_live_xxxxxxxxxxxxxxxx
```

---

## Media

Before posting to most platforms the media file must be accessible at a **public URL**. You can:

1. **Use any public URL** — directly pass a publicly accessible image or video URL in `media_url`.
2. **Upload to PostHive's storage** — upload files to Cloudflare R2 via the dashboard and use the returned `public_url`.

> **Tip:** PostHive itself stores media in Cloudflare R2. For API usage you can host media on any public CDN (S3, R2, Cloudinary, etc.) and pass the direct URL.

---

## The Publish Endpoint

All platform-specific publish requests go through a single endpoint:

```
POST /api/publish
Content-Type: application/json
Authorization: Bearer <your_api_key>
```

### Common Body Fields

| Field          | Type                | Required           | Description                                                       |
| -------------- | ------------------- | ------------------ | ----------------------------------------------------------------- |
| `platform`     | `string`            | ✅                 | Single platform name (e.g. `"twitter"`)                           |
| `platforms`    | `string[]`          | ✅ (or `platform`) | Array of platform names to post to simultaneously                 |
| `caption`      | `string`            | ✅                 | Post text / caption                                               |
| `media_url`    | `string`            | ⚠️                 | Publicly accessible URL of the media file                         |
| `scheduled_at` | `string` (ISO 8601) | ❌                 | Schedule the post for a future time. Must be ≥ 2 minutes from now |

### Check Connected Platforms

```http
GET /api/publish
Authorization: Bearer <your_api_key>
```

Returns all platforms currently connected and active for your account:

```json
{
  "success": true,
  "platforms": ["twitter", "instagram", "facebook", "youtube"]
}
```

---

## Scheduling

Add `scheduled_at` to any publish request to schedule it instead of posting immediately.

```json
{
  "platform": "twitter",
  "caption": "Scheduled post!",
  "media_url": "https://example.com/image.jpg",
  "scheduled_at": "2026-10-10T15:00:00Z"
}
```

> - Must be **ISO 8601** format (UTC recommended).
> - Must be at least **2 minutes in the future**.
> - PostHive uses **Upstash QStash** to deliver the post at the scheduled time.
> - QStash Free supports delays up to **7 days**. For longer schedules, deploy the Cloudflare dispatcher in [`cloudflare/`](../../cloudflare/) and set `CLOUDFLARE_SCHEDULE_DISPATCH_ENABLED=true` in the PostHive app environment. The dispatcher queues long-range posts once they enter QStash's delivery window.

### Retrieve Scheduled Post Status

Use the API key to retrieve scheduled posts and their latest delivery statuses.
The list is scoped to the key owner's account and can include posts created
through the dashboard as well as the API.

```http
GET /api/schedule
Authorization: Bearer <your_api_key>
```

To retrieve one scheduled post, pass the `postId` returned by `POST /api/publish`:

```http
GET /api/schedule?postId=<postId>
Authorization: Bearer <your_api_key>
```

The response contains `posts` with `id`, `status`, `scheduled_at`, `platforms`,
and `results`. Statuses include `scheduled`, `processing`, `posted`, `partial`,
`failed`, and `cancelled`. Poll this endpoint when the external app needs a
fresh status; PostHive does not currently push status changes to external apps.

```json
{
  "posts": [
    {
      "id": "8c2f9481-a111-4a2d-bb7a-74f7d8ba1b11",
      "status": "posted",
      "scheduled_at": "2026-10-10T15:00:00.000Z",
      "platforms": ["youtube"],
      "results": {
        "youtube": {
          "success": true,
          "youtubeVideoId": "video-id"
        }
      }
    }
  ]
}
```

### Cancel a Scheduled Post

Cancel a scheduled post using its PostHive `postId` from the scheduling response:

```http
DELETE /api/post/<postId>/cancel
Authorization: Bearer <your_api_key>
```

Alternatively, send the key as `x-api-key`. API keys can only cancel posts belonging to their account, and the post must still have `scheduled` status.

```bash
curl -X DELETE "https://your-posthive-domain.com/api/post/<postId>/cancel" \
  -H "Authorization: Bearer ph_live_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
```

Successful response:

```json
{
  "success": true,
  "message": "Scheduled post has been cancelled."
}
```

---

## Response Format

### Success

```json
{
  "success": true,
  "platform": "twitter",
  "platforms": ["twitter"],
  "postId": "1234567890",
  "results": {
    "twitter": { "success": true, "postId": "1234567890" }
  }
}
```

### Partial Success (multi-platform)

```json
{
  "success": true,
  "platforms": ["twitter", "instagram"],
  "error": "Instagram posting failed: Missing Page Access Token",
  "results": {
    "twitter": { "success": true, "postId": "1234567890" },
    "instagram": { "success": false, "error": "Missing Page Access Token" }
  }
}
```

### Failure

```json
{
  "success": false,
  "error": "Platform \"reddit\" is not connected or is inactive for this account."
}
```

### Scheduled

```json
{
  "success": true,
  "scheduled": true,
  "platforms": ["twitter"],
  "scheduledAt": "2026-10-10T15:00:00.000Z",
  "results": {
    "twitter": {
      "scheduled": true,
      "postId": "<db-uuid>",
      "messageId": "<qstash-id>"
    }
  }
}
```

---

## Supported Platforms

| Platform    | Guide                          | Media Support        | Text-Only |
| ----------- | ------------------------------ | -------------------- | --------- |
| Twitter / X | [twitter.md](./twitter.md)     | Images, Videos       | ✅        |
| Facebook    | [facebook.md](./facebook.md)   | Images, Videos       | ✅        |
| Instagram   | [instagram.md](./instagram.md) | Images, Videos/Reels | ❌        |
| YouTube     | [youtube.md](./youtube.md)     | Videos only          | ❌        |
| TikTok      | [tiktok.md](./tiktok.md)       | Images, Videos       | ❌        |
| Bluesky     | [bluesky.md](./bluesky.md)     | Images               | ✅        |
| Mastodon    | [mastodon.md](./mastodon.md)   | Images, Videos       | ✅        |

---

## Error Reference

| HTTP Status | Meaning                                            |
| ----------- | -------------------------------------------------- |
| `400`       | Bad request — missing or invalid parameters        |
| `401`       | Unauthorized — missing or invalid API key          |
| `500`       | Server error — check the `error` field for details |
