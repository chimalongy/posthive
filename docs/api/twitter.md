# Posting to Twitter / X

**Platform key:** `"twitter"`

---

## Overview

Twitter/X posting uses **OAuth 1.0a** with your own Developer App credentials. PostHive posts tweets via the **X API v2** (`POST /2/tweets`) and uploads media via the **v1.1 Media Upload** endpoint — the only combination available on the Free tier.

---

## Prerequisites

### 1. Create a Twitter Developer App

1. Go to [developer.x.com](https://developer.x.com) and log in.
2. Create a **Project** and add your App inside it.
   > ⚠️ Your App **must** be inside a Project. Standalone Apps cannot use the v2 tweets endpoint and will receive a `403` error.
3. Under your App → **Keys and Tokens**, collect:
   - **API Key** (Consumer Key)
   - **API Key Secret** (Consumer Secret)
   - **Access Token**
   - **Access Token Secret**
4. Set the App permissions to **Read and Write**.

### 2. Connect Twitter in PostHive Dashboard

Go to **Dashboard → Platforms → Twitter** and enter the four credentials above. PostHive will verify the connection.

---

## Required Credentials

| Field | Description |
|-------|-------------|
| `apiKey` | Your App's Consumer Key |
| `apiKeySecret` | Your App's Consumer Secret |
| `accessToken` | User Access Token (Read+Write) |
| `accessTokenSecret` | User Access Token Secret |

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
  "platform": "twitter",
  "caption": "Hello from PostHive API! 🚀"
}
```

**Response:**
```json
{
  "success": true,
  "platform": "twitter",
  "postId": "1910000000000000000",
  "results": {
    "twitter": { "success": true, "postId": "1910000000000000000" }
  }
}
```

---

### Image Post

Provide a publicly accessible image URL. Supported formats: **JPEG, PNG, GIF, WEBP**.

```json
{
  "platform": "twitter",
  "caption": "Check out this photo! 📸",
  "media_url": "https://your-cdn.com/photo.jpg"
}
```

> **Image limits (Twitter Free tier):**  
> - Max size: 5 MB  
> - Formats: JPG, PNG, GIF, WEBP

---

### Video Post

Set `media_url` to a publicly accessible MP4. PostHive automatically detects video by the `Content-Type` header of the URL.

```json
{
  "platform": "twitter",
  "caption": "Watch this video! 🎬",
  "media_url": "https://your-cdn.com/video.mp4"
}
```

> **Video limits (Twitter Free tier):**  
> - Format: MP4  
> - Max size: 512 MB  
> - Max duration: 140 seconds  
> - Aspect ratio: 1:2.39 to 2.39:1  
> PostHive uploads video using the chunked INIT/APPEND/FINALIZE flow and polls until Twitter finishes processing before tweeting.

---

### Scheduled Post

```json
{
  "platform": "twitter",
  "caption": "This tweet goes out Friday at noon! ⏰",
  "media_url": "https://your-cdn.com/image.jpg",
  "scheduled_at": "2026-10-10T12:00:00Z"
}
```

**Response:**
```json
{
  "success": true,
  "scheduled": true,
  "scheduledAt": "2026-10-10T12:00:00.000Z",
  "results": {
    "twitter": {
      "scheduled": true,
      "postId": "b3f9...",
      "messageId": "msg_..."
    }
  }
}
```

---

### Multi-Platform (same payload to Twitter + another platform)

```json
{
  "platforms": ["twitter", "bluesky"],
  "caption": "Posting everywhere at once! 🌐",
  "media_url": "https://your-cdn.com/image.jpg"
}
```

---

## Caption Limits

| Type | Limit |
|------|-------|
| Tweet text | 280 characters |

---

## API Tier Requirements

| Feature | Free Tier | Basic Tier |
|---------|-----------|-----------|
| POST /2/tweets | ✅ | ✅ |
| Image upload (v1.1) | ✅ | ✅ |
| Video upload (v1.1 chunked) | ✅ | ✅ |
| POST /1.1/statuses/update | ❌ | ✅ |

---

## Error Reference

| Error | Cause | Fix |
|-------|-------|-----|
| `403: attached to a project` | App is a Standalone App, not inside a Project | Move App into a Project in the X Developer Portal |
| `401: Unauthorized` | Wrong credentials or insufficient permissions | Check API Key / Secret and Access Token |
| `Twitter image upload failed (400)` | Invalid or too-large image | Resize image to under 5 MB |
| `Missing Twitter credentials` | Credential field is empty | Reconnect Twitter in PostHive settings |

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
    platform: 'twitter',
    caption: 'Posted via PostHive API 🚀',
    media_url: 'https://your-cdn.com/photo.jpg',
  }),
});

const data = await response.json();
console.log(data.postId); // X tweet ID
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
        'platform': 'twitter',
        'caption': 'Posted via PostHive API 🚀',
        'media_url': 'https://your-cdn.com/photo.jpg',
    }
)

data = response.json()
print(data['postId'])  # X tweet ID
```
