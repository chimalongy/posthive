# Posting to Mastodon

**Platform key:** `"mastodon"`

---

## Overview

Mastodon is a **decentralized network** — each instance (server) is independent. PostHive dynamically registers an OAuth application on your chosen instance and uses the **Mastodon API v1/v2** to post statuses and upload media. Images and videos are both supported.

---

## Prerequisites

### 1. Know Your Instance URL

Mastodon has thousands of instances. Your instance URL is the domain you signed up on, for example:
- `https://mastodon.social`
- `https://fosstodon.org`
- `https://hachyderm.io`

### 2. Connect Mastodon in PostHive Dashboard

Go to **Dashboard → Platforms → Mastodon**:

1. Enter your **instance URL** (e.g. `mastodon.social`).
2. PostHive automatically registers the PostHive app on your instance.
3. You are redirected to your Mastodon instance to authorize the app.
4. PostHive stores your `instanceUrl`, `accessToken`, `clientId`, and `clientSecret`.

You do **not** need to create an app manually — PostHive handles all registration steps.

---

## Required Credentials (stored internally)

| Field | Description |
|-------|-------------|
| `instanceUrl` | Your Mastodon instance URL (e.g. `https://mastodon.social`) |
| `accessToken` | OAuth 2.0 Access Token |
| `clientId` | OAuth Client ID (registered on your instance) |
| `clientSecret` | OAuth Client Secret |

---

## Posting

### Text-Only Post (Toot)

```http
POST /api/publish
Authorization: Bearer <your_posthive_api_key>
Content-Type: application/json
```

```json
{
  "platform": "mastodon",
  "caption": "Hello Mastodon from PostHive! 🐘"
}
```

**Response:**
```json
{
  "success": true,
  "platform": "mastodon",
  "postId": "114523456789012345",
  "results": {
    "mastodon": { "success": true, "postId": "114523456789012345" }
  }
}
```

---

### Image Post

```json
{
  "platform": "mastodon",
  "caption": "Beautiful photo 🌸 #photography",
  "media_url": "https://your-cdn.com/photo.jpg"
}
```

PostHive downloads the image from `media_url`, uploads it to your Mastodon instance via `POST /api/v2/media` (with a fallback to `v1/media` for older instances), then includes the returned `media_id` in the status post.

> **Image limits (Mastodon defaults — may vary by instance):**  
> - Max file size: 16 MB  
> - Formats: JPEG, PNG, GIF, WEBP  
> - Image attachment limits: up to 4 per status

---

### Video Post

```json
{
  "platform": "mastodon",
  "caption": "Watch this! 🎬 #video",
  "media_url": "https://your-cdn.com/video.mp4"
}
```

PostHive automatically detects video from the `Content-Type` header.

> **Video processing:**  
> Mastodon processes video uploads asynchronously. After uploading, PostHive polls the media status endpoint every **2 seconds** (up to 60 seconds) until a `url` is assigned, confirming processing is complete. The status post is only sent after processing succeeds.

> **Video limits (Mastodon defaults):**  
> - Max file size: 99 MB  
> - Formats: MP4, M4V, MOV, WebM  

---

### Scheduled Post

```json
{
  "platform": "mastodon",
  "caption": "Scheduled toot! 🐘",
  "media_url": "https://your-cdn.com/image.jpg",
  "scheduled_at": "2026-10-16T11:00:00Z"
}
```

---

## Multi-Instance Support

PostHive fully supports posting to accounts on **different Mastodon instances**. Each account connection stores its own `instanceUrl` and `accessToken`. To post to multiple Mastodon instances simultaneously, connect each account separately in the dashboard.

---

## Instance Compatibility

PostHive handles compatibility automatically:

| API Version | Usage |
|-------------|-------|
| `POST /api/v2/media` | Primary media upload endpoint (modern instances) |
| `POST /api/v1/media` | Fallback for legacy instances (returns `404` on v2) |
| `POST /api/v1/statuses` | Status / toot creation (all instances) |

---

## Limitations

| Feature | Supported |
|---------|-----------|
| Text posts | ✅ |
| Image posts | ✅ |
| Video posts | ✅ |
| Custom content warnings (CW) | ❌ (not yet) |
| Visibility (`public`, `followers-only`, `direct`) | ❌ (defaults to public) |
| Scheduled / delayed posting | ✅ (via QStash) |

---

## Error Reference

| Error | Cause | Fix |
|-------|-------|-----|
| `Missing Mastodon connection credentials` | `instanceUrl` or `accessToken` not stored | Reconnect Mastodon in dashboard |
| `Failed to register App on instance <url>` | Instance URL is wrong or instance is down | Check the URL and try again |
| `Mastodon media upload failed (422)` | File too large or format not accepted | Check instance limits and file format |
| `Mastodon media processing timed out` | Video took too long to process | Use a smaller/lighter video file |
| `Mastodon posting failed: <reason>` | Instance rejected the post | Check caption length (500 chars default) |
| `Failed to download media from storage` | `media_url` is not publicly accessible | Use a direct, public URL |

---

## Caption Limits

Most Mastodon instances allow up to **500 characters** per toot, but some instances set higher or lower limits. If you exceed the limit, the instance will return an error.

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
    platform: 'mastodon',
    caption: 'Tooting via PostHive! 🐘 #api #automation',
    media_url: 'https://your-cdn.com/photo.jpg',
  }),
});

const data = await response.json();
console.log(data.postId); // Mastodon status ID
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
        'platform': 'mastodon',
        'caption': 'Tooting via PostHive! 🐘 #api #automation',
        'media_url': 'https://your-cdn.com/photo.jpg',
    }
)

data = response.json()
print(data['postId'])  # Mastodon status ID
```
