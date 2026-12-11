# Posting to Bluesky

**Platform key:** `"bluesky"`

---

## Overview

Bluesky posting uses the **AT Protocol** with **App Passwords** — no OAuth flow required. PostHive creates a session, uploads media blobs, then publishes a post record to your Bluesky feed. Sessions are cached and automatically renewed when expired.

> ⚠️ **Video posting is not yet supported on Bluesky** via the AT Protocol. Only images and text are available.

---

## Prerequisites

### 1. Create a Bluesky App Password

1. Log in to [bsky.app](https://bsky.app).
2. Go to **Settings → Privacy and Security → App Passwords**.
3. Click **Add App Password**, give it a name (e.g. "PostHive"), and click **Create**.
4. Copy the App Password shown — it will **not** be shown again.

> **Use an App Password, not your main account password.** App passwords have limited scope and can be revoked independently.

### 2. Your Bluesky Handle

Your handle is your username, e.g. `yourname.bsky.social` or a custom domain handle like `yourname.com`.

### 3. Connect Bluesky in PostHive Dashboard

Go to **Dashboard → Platforms → Bluesky**, enter your **handle** and **App Password**. PostHive will verify the credentials by creating a session, then store the session tokens.

---

## Required Credentials

| Field | Description |
|-------|-------------|
| `identifier` | Your Bluesky handle (e.g. `yourname.bsky.social`) |
| `password` | Your Bluesky App Password |

---

## Posting

### Text-Only Post

```http
POST /api/publish
Authorization: Bearer <your_posthive_api_key>
Content-Type: application/json
```

```json
{
  "platform": "bluesky",
  "caption": "Hello Bluesky from PostHive! 🦋"
}
```

**Response:**
```json
{
  "success": true,
  "platform": "bluesky",
  "postId": "at://did:plc:xxxxx/app.bsky.feed.post/xxxxx",
  "results": {
    "bluesky": {
      "success": true,
      "postId": "at://did:plc:xxxxx/app.bsky.feed.post/xxxxx"
    }
  }
}
```

The `postId` is the full **AT URI** of the post record (e.g. `at://did:plc:.../app.bsky.feed.post/...`).

---

### Image Post

```json
{
  "platform": "bluesky",
  "caption": "Look at this! 🌿",
  "media_url": "https://your-cdn.com/photo.jpg"
}
```

PostHive downloads the image from the URL, uploads it as a blob to the AT Protocol repository (`com.atproto.repo.uploadBlob`), then embeds it in the post record as `app.bsky.embed.images`.

> **Image requirements:**  
> - Formats: JPEG, PNG, GIF, WebP  
> - Max blob size: **1 MB** (Bluesky's limit)  
> - Up to 4 images per post (currently PostHive sends 1)

The image MIME type is automatically detected from the URL's `Content-Type` header and passed to the blob upload endpoint.

---

### Scheduled Post

```json
{
  "platform": "bluesky",
  "caption": "Scheduled for later 📅",
  "media_url": "https://your-cdn.com/photo.jpg",
  "scheduled_at": "2026-10-14T08:00:00Z"
}
```

---

## Session Handling

PostHive caches your Bluesky session tokens (`accessJwt` and `refreshJwt`) after the first login. On each post:

1. If a cached session exists, it is used directly.
2. If the `accessJwt` has expired (you receive `ExpiredToken` or `AuthenticationRequired`), PostHive automatically re-creates the session using your stored `identifier` and `password`.
3. The new session tokens are saved back to your account.

This means you almost never need to manually reconnect Bluesky.

---

## Limitations

| Feature | Supported |
|---------|-----------|
| Text posts | ✅ |
| Image posts (up to 1 image) | ✅ |
| Video posts | ❌ (not yet supported by Bluesky) |
| Custom domain handles | ✅ |
| Thread / reply posts | ❌ (not yet) |
| Scheduling | ✅ (via QStash) |

---

## Error Reference

| Error | Cause | Fix |
|-------|-------|-----|
| `Missing Bluesky identifier or password` | Credentials not connected | Connect Bluesky in dashboard |
| `Video posting is not supported on Bluesky yet` | `media_url` is a video | Use an image URL instead |
| `Bluesky login failed: Invalid identifier or password` | Wrong handle or App Password | Check credentials; regenerate App Password |
| `Bluesky blob upload failed` | Image too large or format issue | Ensure image is under 1 MB |
| `Failed to download media from storage` | `media_url` is not publicly accessible | Use a direct, public URL |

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
    platform: 'bluesky',
    caption: 'Posting to Bluesky via PostHive! 🦋',
    media_url: 'https://your-cdn.com/photo.jpg',
  }),
});

const data = await response.json();
console.log(data.postId); // AT URI: at://did:plc:.../app.bsky.feed.post/...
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
        'platform': 'bluesky',
        'caption': 'Posting to Bluesky via PostHive! 🦋',
        'media_url': 'https://your-cdn.com/photo.jpg',
    }
)

data = response.json()
print(data['postId'])  # AT URI
```
