# Posting to Instagram

**Platform key:** `"instagram"`

---

## Overview

Instagram posting uses the **Instagram Graph API v22.0** and is only available for **Instagram Business** or **Creator** accounts linked to a **Facebook Page**. Personal Instagram accounts are not supported.

PostHive creates a media container, polls until it is ready, then publishes it. Token refresh is handled automatically.

> ⚠️ **Text-only posts are not supported on Instagram.** Every request must include a `media_url`.

---

## Prerequisites

### 1. Requirements

- An **Instagram Business** or **Creator** account
- A **Facebook Page** linked to the Instagram account
- A **Facebook Developer App** with the following permissions:
  - `instagram_basic`
  - `instagram_content_publish`
  - `pages_read_engagement`
  - `pages_manage_posts`

### 2. Set Up Your Facebook App

1. Go to [developers.facebook.com](https://developers.facebook.com) and create an App.
2. Add the **Instagram Graph API** product.
3. Get your **App ID** and **App Secret**.

### 3. Get the Required IDs and Tokens

**Step 1 — Get a long-lived User Access Token:**
```
GET https://graph.facebook.com/v22.0/oauth/access_token
  ?grant_type=fb_exchange_token
  &client_id=<APP_ID>
  &client_secret=<APP_SECRET>
  &fb_exchange_token=<SHORT_LIVED_USER_TOKEN>
```

**Step 2 — Get your Facebook Page ID and Page Access Token:**
```
GET https://graph.facebook.com/v22.0/me/accounts?access_token=<USER_TOKEN>
```

**Step 3 — Get your Instagram Business Account ID:**
```
GET https://graph.facebook.com/v22.0/<PAGE_ID>?fields=instagram_business_account&access_token=<PAGE_ACCESS_TOKEN>
```

### 4. Connect Instagram in PostHive Dashboard

Go to **Dashboard → Platforms → Instagram** and complete the Facebook OAuth flow. PostHive will automatically link your Instagram Business Account.

---

## Required Credentials

| Field | Description |
|-------|-------------|
| `appId` | Facebook App ID |
| `appSecret` | Facebook App Secret |
| `pageId` | Facebook Page ID linked to the Instagram account |
| `pageAccessToken` | Long-lived Page Access Token |
| `accessToken` | Long-lived User Access Token (used for refresh) |
| `igBusinessAccountId` | Instagram Business Account ID |

---

## Posting

### Image Post

```http
POST /api/publish
Authorization: Bearer <your_posthive_api_key>
Content-Type: application/json
```

```json
{
  "platform": "instagram",
  "caption": "Golden hour 🌅 #photography #sunset",
  "media_url": "https://your-cdn.com/golden-hour.jpg"
}
```

The image must be:
- Hosted at a **publicly accessible URL**
- Format: **JPEG** (PNG is converted by Instagram)
- Aspect ratio: Between **4:5** and **1.91:1**
- Min width: 320px, Max width: 1440px

**Response:**
```json
{
  "success": true,
  "platform": "instagram",
  "postId": "17841234567890123",
  "results": {
    "instagram": { "success": true, "postId": "17841234567890123" }
  }
}
```

---

### Video / Reel Post

```json
{
  "platform": "instagram",
  "caption": "Our latest reel 🎬 #reel #trending",
  "media_url": "https://your-cdn.com/reel.mp4"
}
```

PostHive automatically detects video from the `Content-Type` header. Videos are uploaded as **Reels** using the `REELS` media type.

> **Reel requirements:**  
> - Format: **MP4** (H.264 codec, AAC audio)  
> - Duration: 3 seconds – 15 minutes  
> - Aspect ratio: **9:16** strongly recommended  
> - Min resolution: 500 × 888px  
> - Max file size: 1 GB  
> - The video URL must be **publicly accessible** — Instagram's servers will download it

**How it works internally:**
1. PostHive creates a video media container with `media_type: REELS`
2. Polls the container's `status_code` every 3 seconds until it reaches `FINISHED` (max 2 minutes)
3. Publishes the container once processing completes

---

### Scheduled Post

```json
{
  "platform": "instagram",
  "caption": "Big news dropping tomorrow! 🔥",
  "media_url": "https://your-cdn.com/teaser.jpg",
  "scheduled_at": "2026-10-12T09:00:00Z"
}
```

---

## Token Refresh Behaviour

PostHive automatically refreshes Instagram tokens when they are within **7 days of expiry** (tokens last ~60 days). When a refresh occurs, the updated `accessToken`, `pageAccessToken`, and `token_expires_at` are saved back to your account.

---

## Limitations

| Feature | Supported |
|---------|-----------|
| Image posts | ✅ |
| Video / Reels | ✅ |
| Carousels (multi-image) | ❌ (not yet) |
| Stories | ❌ (not yet) |
| Text-only posts | ❌ |
| Personal accounts | ❌ |

---

## Error Reference

| Error | Cause | Fix |
|-------|-------|-----|
| `Instagram posts require an image or video` | No `media_url` provided | Always include `media_url` |
| `Missing Instagram Business Account ID or Page Access Token` | Credentials incomplete | Reconnect Instagram via dashboard |
| `Instagram media container creation failed` | Invalid media URL or format | Ensure URL is public and media meets format requirements |
| `Instagram media processing timed out` | Video too large / slow processing | Use a smaller/faster-encoding video file |
| `Instagram media processing failed` | Video format not accepted | Re-encode to H.264 MP4 with AAC audio |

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
    platform: 'instagram',
    caption: 'New post! ✨ #posthive #api',
    media_url: 'https://your-cdn.com/post.jpg',
  }),
});

const data = await response.json();
console.log(data.postId); // Instagram media ID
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
        'platform': 'instagram',
        'caption': 'New post! ✨ #posthive #api',
        'media_url': 'https://your-cdn.com/post.jpg',
    }
)

data = response.json()
print(data['postId'])  # Instagram media ID
```
