# Posting to Facebook

**Platform key:** `"facebook"`

---

## Overview

Facebook posting targets a **Facebook Page** (not a personal profile) using the **Facebook Graph API v22.0**. PostHive supports text posts, photo posts, and video posts. Long-lived page access tokens are automatically refreshed when they are within 7 days of expiry.

---

## Prerequisites

### 1. Create a Facebook App

1. Go to [developers.facebook.com](https://developers.facebook.com) and create a new App.
2. Add the **Pages API** product to your App.
3. Get your **App ID** and **App Secret**.

### 2. Get a Page Access Token

You need a **long-lived Page Access Token** for the page you want to post to.

**Step-by-step:**
1. Use the [Graph API Explorer](https://developers.facebook.com/tools/explorer/) to generate a **User Access Token** with these permissions:
   - `pages_manage_posts`
   - `pages_read_engagement`
2. Exchange the short-lived user token for a **long-lived user token**:
   ```
   GET https://graph.facebook.com/v22.0/oauth/access_token
     ?grant_type=fb_exchange_token
     &client_id=<APP_ID>
     &client_secret=<APP_SECRET>
     &fb_exchange_token=<SHORT_LIVED_USER_TOKEN>
   ```
3. Fetch the **Page Access Token** using the long-lived user token:
   ```
   GET https://graph.facebook.com/v22.0/<PAGE_ID>?fields=access_token&access_token=<LONG_LIVED_USER_TOKEN>
   ```

> **Note:** PostHive automatically refreshes tokens when they are near expiry, but you need to provide valid initial credentials.

### 3. Find your Page ID

Open your Facebook Page → **About** → scroll to the bottom to find the **Page ID**, or use the Graph API Explorer to query `/me/accounts`.

### 4. Connect Facebook in PostHive Dashboard

Go to **Dashboard → Platforms → Facebook** and complete the OAuth flow. PostHive will store your App ID, App Secret, Page ID, and Page Access Token.

---

## Required Credentials

| Field | Description |
|-------|-------------|
| `appId` | Facebook App ID |
| `appSecret` | Facebook App Secret |
| `pageId` | Target Facebook Page ID |
| `pageAccessToken` | Long-lived Page Access Token |
| `accessToken` | Long-lived User Access Token (used for refresh) |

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
  "platform": "facebook",
  "caption": "Hello from PostHive! 👋"
}
```

**Response:**
```json
{
  "success": true,
  "platform": "facebook",
  "postId": "123456789_987654321",
  "results": {
    "facebook": { "success": true, "postId": "123456789_987654321" }
  }
}
```

---

### Photo Post

```json
{
  "platform": "facebook",
  "caption": "Beautiful sunset 🌅",
  "media_url": "https://your-cdn.com/sunset.jpg"
}
```

> **Photo limits:**  
> - Formats: JPG, PNG, GIF, BMP, TIFF  
> - Max size: 4 MB  
> - The image must be hosted at a **publicly accessible URL**

---

### Video Post

```json
{
  "platform": "facebook",
  "caption": "Our latest product demo 🎥",
  "media_url": "https://your-cdn.com/demo.mp4"
}
```

PostHive detects video by the `Content-Type` of the URL. For Facebook video posts, it uses the `/<page_id>/videos` endpoint with `file_url`, so your video must be at a **publicly reachable URL** that Facebook's servers can fetch from.

> **Video limits:**  
> - Formats: MP4 (recommended), MOV  
> - Max size: 10 GB  
> - Max duration: 240 minutes  
> - Min duration: 1 second

---

### Scheduled Post

```json
{
  "platform": "facebook",
  "caption": "Our big announcement is here! 🎉",
  "media_url": "https://your-cdn.com/announcement.jpg",
  "scheduled_at": "2026-10-15T10:00:00Z"
}
```

**Response:**
```json
{
  "success": true,
  "scheduled": true,
  "scheduledAt": "2026-10-15T10:00:00.000Z",
  "results": {
    "facebook": { "scheduled": true, "postId": "b3f9..." }
  }
}
```

---

## Token Refresh Behaviour

PostHive automatically attempts to refresh your Facebook/Page access token when it is within **7 days of expiry**. If a refresh succeeds, the updated tokens are saved back to your account — no action needed.

If both `appId` and `appSecret` are stored (set during the OAuth connect flow), refreshes happen silently.

---

## Error Reference

| Error | Cause | Fix |
|-------|-------|-----|
| `Missing Facebook Page Access Token or Page ID` | Credentials not stored | Reconnect Facebook in settings |
| `Facebook video upload failed` | Video URL unreachable by Facebook servers | Ensure URL is public and returns correct Content-Type |
| `Facebook page token refresh failed` | App credentials invalid or token revoked | Re-authenticate via dashboard OAuth flow |
| `(#200) The user hasn't authorized the application to perform this action` | Missing `pages_manage_posts` permission | Re-connect with the correct permissions |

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
    platform: 'facebook',
    caption: 'Launching our new feature today! 🚀',
    media_url: 'https://your-cdn.com/feature-banner.jpg',
  }),
});

const data = await response.json();
console.log(data.postId); // Facebook post ID (format: pageId_postId)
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
        'platform': 'facebook',
        'caption': 'Launching our new feature today! 🚀',
        'media_url': 'https://your-cdn.com/feature-banner.jpg',
    }
)

data = response.json()
print(data['postId'])
```
