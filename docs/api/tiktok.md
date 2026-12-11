# Posting to TikTok

**Platform key:** `"tiktok"`

---

## Overview

TikTok posting in PostHive is powered by the **Buffer GraphQL API**. Because TikTok's direct developer API has strict requirements (business account verification, allowlisting), PostHive routes TikTok posts through Buffer, which has an established integration. You need an active **Buffer account** with your TikTok connected.

> ⚠️ **Media is required for TikTok.** Text-only posts are not supported.

---

## Prerequisites

### 1. Create a Buffer Account

1. Go to [buffer.com](https://buffer.com) and sign up for an account.
2. Connect your **TikTok account** inside Buffer at [publish.buffer.com](https://publish.buffer.com).

### 2. Get Your Buffer API Key

1. In Buffer, go to **Account Settings** → **API Access** (or visit [publish.buffer.com/app/profile/api](https://publish.buffer.com/app/profile/api)).
2. Generate a **Personal Access Token** (this is your Buffer API key).

### 3. Connect TikTok in PostHive Dashboard

Go to **Dashboard → Platforms → TikTok** and enter your Buffer API Key. PostHive will:
1. Call the Buffer GraphQL API to discover your TikTok channel(s).
2. Store the `channelId` automatically.

If you have multiple TikTok accounts in Buffer, PostHive picks the first one. You can specify a preferred `channelId` manually during connection.

---

## Required Credentials (stored internally)

| Field | Description |
|-------|-------------|
| `bufferApiKey` | Your Buffer Personal Access Token |
| `channelId` | TikTok Channel ID in Buffer (auto-discovered) |
| `organizationId` | Buffer Organization ID (auto-discovered) |

---

## Posting

### Video Post

```http
POST /api/publish
Authorization: Bearer <your_posthive_api_key>
Content-Type: application/json
```

```json
{
  "platform": "tiktok",
  "caption": "Watch this! 🎬",
  "media_url": "https://your-cdn.com/video.mp4"
}
```

PostHive automatically detects the media type. If the URL returns a `video/*` Content-Type or has a video extension (`.mp4`, `.mov`, `.avi`, `.webm`), it is treated as a video.

**Response:**
```json
{
  "success": true,
  "platform": "tiktok",
  "postId": "buffer_post_id_xxxxx",
  "tiktokPostId": "buffer_post_id_xxxxx",
  "results": {
    "tiktok": { "success": true, "postId": "buffer_post_id_xxxxx" }
  }
}
```

> **Note:** The `postId` returned is the **Buffer post ID**, not the native TikTok post ID. The post is queued in Buffer and published to TikTok from there.

---

### Image Post

```json
{
  "platform": "tiktok",
  "caption": "Photo post on TikTok 📸",
  "media_url": "https://your-cdn.com/photo.jpg"
}
```

---

### Post with Hashtags / Tags

You can include tags via the `tags` field. PostHive automatically appends them as `#hashtag` to the caption (avoiding duplicates).

```json
{
  "platform": "tiktok",
  "caption": "My latest video",
  "media_url": "https://your-cdn.com/video.mp4",
  "tags": ["fyp", "trending", "viral"]
}
```

Tags can also be a comma-separated string:

```json
{
  "tags": "fyp, trending, viral"
}
```

This results in a caption like: `"My latest video #fyp #trending #viral"`.

You can also include hashtags directly in the `caption` — PostHive won't duplicate them.

---

### Scheduled Post

```json
{
  "platform": "tiktok",
  "caption": "Dropping something big! 🔥",
  "media_url": "https://your-cdn.com/teaser.mp4",
  "scheduled_at": "2026-10-18T16:00:00Z"
}
```

PostHive schedules the post via **Upstash QStash** and then sends it to Buffer at the scheduled time.

---

## How It Works Internally

1. PostHive calls the Buffer GraphQL API with a `createPost` mutation.
2. The `mode` is set to `"shareNow"` for immediate posts.
3. Media assets are passed as either `video.url` or `image.url` inside the `assets` array.
4. Buffer handles the actual delivery to TikTok.

---

## Limitations

| Feature | Supported |
|---------|-----------|
| Video posts | ✅ |
| Image posts | ✅ |
| Hashtags / Tags | ✅ |
| Text-only posts | ❌ |
| Native TikTok API | ❌ (via Buffer only) |
| Multiple TikTok accounts | Connect the preferred one first in Buffer |

---

## Error Reference

| Error | Cause | Fix |
|-------|-------|-----|
| `Missing Buffer API Key or TikTok Channel ID` | TikTok not connected in PostHive | Connect via dashboard |
| `TikTok requires a media asset` | No `media_url` provided | Always include `media_url` |
| `No TikTok channel found in your Buffer account` | TikTok not connected in Buffer | Go to [publish.buffer.com](https://publish.buffer.com) and connect TikTok |
| `Buffer error: <message>` | Buffer rejected the post | Check Buffer account status and TikTok connection |
| `Buffer API request failed (401)` | Invalid or expired Buffer API key | Regenerate your Buffer API key |

---

## Full Code Example (Node.js)

```js
const response = await fetch('https://your-posthive-domain.com/api/publish', {
  method: 'POST',
  headers: {
    'Authorization': 'Bearer ph_live_xxxxxxxxxxxxxx',
    'Content-Type': 'application/json',
  },
  body: JSON.stringify({
    platform: 'tiktok',
    caption: 'Check out this video!',
    media_url: 'https://your-cdn.com/video.mp4',
    tags: ['fyp', 'viral'],
  }),
});

const data = await response.json();
console.log(data.tiktokPostId); // Buffer post ID
```

```python
import requests

response = requests.post(
    'https://your-posthive-domain.com/api/publish',
    headers={
        'Authorization': 'Bearer ph_live_xxxxxxxxxxxxxx',
        'Content-Type': 'application/json',
    },
    json={
        'platform': 'tiktok',
        'caption': 'Check out this video!',
        'media_url': 'https://your-cdn.com/video.mp4',
        'tags': ['fyp', 'viral'],
    }
)

data = response.json()
print(data['tiktokPostId'])  # Buffer post ID
```
