# Posting to YouTube (via Anaella)

**Platform key:** `"youtube"`

---

## Overview

YouTube posting in PostHive is powered by the **Anaella API** (`https://api.anaella.com`, `POST /v1/posts`). You no longer need to create a Google Cloud Project, configure YouTube OAuth redirect URIs, or manage chunked uploads in PostHive — Anaella handles YouTube authentication, token refreshes, video ingestion, and asynchronous publishing.

> ⚠️ **YouTube only accepts video files.** Image-only or text-only posts are not supported.

---

## Prerequisites

### 1. Create an Anaella Workspace & API Key

1. Sign in at [anaella.com](https://anaella.com).
2. Go to **Settings → API keys** and generate an API key (starts with `ana_...`).
3. (Optional) Connect your YouTube channel inside Anaella. If you haven't connected it yet, PostHive can redirect you to Anaella's hosted connect session automatically.

### 2. Connect YouTube in PostHive Dashboard

Go to **Dashboard → Platforms → YouTube**, paste your **Anaella API Key** (and optionally a specific **YouTube Channel ID** if your Anaella workspace has multiple YouTube channels), and click **Save Credentials**:

- If a YouTube channel is already connected in Anaella, PostHive detects and links it automatically.
- If no YouTube channel is connected yet (or it needs reconnection), PostHive generates an Anaella hosted connect URL (`POST /v1/connect/sessions`), redirects you to authorize YouTube, and finalizes the connection upon return.

---

## Stored Credentials (internal)

| Field | Description |
|-------|-------------|
| `anaellaApiKey` | Your Anaella API key (`ana_...`) |
| `channelId` | Connected YouTube channel ID in Anaella (auto-discovered) |
| `channelName` | Channel display name |
| `channelHandle` | Channel handle (if available) |

---

## Posting

### Basic Video Upload

```http
POST /api/publish
Authorization: Bearer <your_posthive_api_key>
Content-Type: application/json
```

```json
{
  "platform": "youtube",
  "post_title": "My Awesome Video",
  "description": "Full description of the video goes here.",
  "media_url": "https://your-cdn.com/video.mp4"
}
```

> **Required for YouTube:** `post_title`, `media_url` (must be a video URL), and `description` are required. `thumbnail_url` and all other metadata fields are optional.

**Response:**
```json
{
  "success": true,
  "platform": "youtube",
  "platforms": ["youtube"],
  "postId": "anaella_post_id",
  "anaellaPostId": "anaella_post_id",
  "results": {
    "youtube": {
      "success": true,
      "postId": "anaella_post_id",
      "anaellaPostId": "anaella_post_id",
      "channelId": "yt_channel_id",
      "youtubeUrl": null,
      "status": "publishing",
      "privacyStatus": "public",
      "scheduledOnYouTube": false,
      "note": "Submitted to YouTube via Anaella. Video processing/publishing runs asynchronously."
    }
  }
}
```

> **Note:** Anaella publishes videos asynchronously. The initial `status` is `"publishing"` (or `"scheduled"` when scheduled), and `youtubeUrl` is populated on Anaella (`GET /v1/posts/{id}`) once publishing completes.

---

### Full Metadata Example (Thumbnail, Tags, Category, Flags)

```json
{
  "platform": "youtube",
  "post_title": "My Video Title",
  "description": "Video description here.",
  "media_url": "https://your-cdn.com/video.mp4",
  "thumbnail_url": "https://your-cdn.com/thumbnail.jpg",
  "privacy_status": "unlisted",
  "tags": ["posthive", "tutorial", "api"],
  "category_id": "28",
  "made_for_kids": false,
  "ai_generated": false
}
```

> **Thumbnail requirements (Anaella / YouTube):**
> - Must be a publicly accessible **HTTPS** URL pointing to a **JPEG** or **PNG** image (max 2 MB).
> - The YouTube channel must have phone verification enabled on YouTube to accept custom thumbnails.

---

### Scheduling

PostHive supports two scheduling modes for YouTube:

#### Method 1 — Anaella Native Scheduling (Default / Recommended)
PostHive submits the post immediately to Anaella `POST /v1/posts` with `when` set to your ISO-8601 `scheduled_at` timestamp.

```json
{
  "platform": "youtube",
  "post_title": "Launch Day Video 🚀",
  "description": "Our product launches today!",
  "media_url": "https://your-cdn.com/launch.mp4",
  "privacy_status": "public",
  "scheduled_at": "2026-10-20T14:00:00Z",
  "youtube_schedule_type": "anaella"
}
```

#### Method 2 — PostHive Delayed Queue (QStash)
PostHive holds the job in QStash and forwards the upload to Anaella when `scheduled_at` arrives:

```json
{
  "platform": "youtube",
  "post_title": "Launch Day Video 🚀",
  "description": "Our product launches today!",
  "media_url": "https://your-cdn.com/launch.mp4",
  "scheduled_at": "2026-10-20T14:00:00Z",
  "youtube_schedule_type": "posthive"
}
```

---

## Field Reference

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `post_title` | `string` | ✅ | Video title (max 100 chars; aliases: `postTitle`, `title`) |
| `description` | `string` | ✅ | Video description (sent as `text` to Anaella) |
| `media_url` | `string` | ✅ | Publicly accessible video URL (alias: `mediaUrl`) |
| `thumbnail_url` | `string` | ❌ | Public HTTPS JPEG or PNG URL (alias: `thumbnailUrl`) |
| `tags` | `string[]` or `string` | ❌ | Video tags (array or comma-separated) |
| `privacy_status` | `string` | ❌ | `"public"` (default), `"unlisted"`, `"private"` (alias: `privacyStatus`) |
| `category_id` | `string` | ❌ | YouTube category ID (e.g. `"22"`, `"27"`, `"28"`; alias: `categoryId`) |
| `made_for_kids` | `boolean` | ❌ | COPPA designation (alias: `madeForKids`) |
| `ai_generated` | `boolean` | ❌ | Discloses realistic AI-made/altered content (alias: `aiGenerated`) |
| `scheduled_at` | `string` | ❌ | ISO-8601 datetime for scheduling (alias: `scheduledAt`) |
| `youtube_schedule_type` | `string` | ❌ | `"anaella"` (or `"youtube_native"` / `"posthive"`) |

---

## Error Reference

| Error | Cause | Fix |
|-------|-------|-----|
| `Missing Anaella API Key or YouTube Channel ID` | YouTube not connected in PostHive | Connect via **Dashboard → Platforms → YouTube** |
| `No YouTube channel found in your Anaella workspace` | No YouTube channel linked in Anaella | Link YouTube in Anaella or complete the hosted connect redirect |
| `Your YouTube channel "..." needs to be reconnected in Anaella` | Channel OAuth expired in Anaella | Reconnect YouTube in Platforms / Anaella |
| `YouTube only supports video files` | `media_url` is missing or not a video | Provide a public video URL |

---

## Full Code Example

```js
const response = await fetch('https://your-posthive-domain.com/api/publish', {
  method: 'POST',
  headers: {
    'Authorization': 'Bearer ph_live_xxxxxxxxxxxxxx',
    'Content-Type': 'application/json',
  },
  body: JSON.stringify({
    platform: 'youtube',
    post_title: 'PostHive + Anaella Demo',
    description: 'Uploaded automatically using PostHive and the Anaella API.',
    media_url: 'https://your-cdn.com/demo.mp4',
    thumbnail_url: 'https://your-cdn.com/thumb.jpg',
    tags: ['posthive', 'anaella', 'api'],
    privacy_status: 'public',
    category_id: '28',
    made_for_kids: false,
    ai_generated: false,
  }),
});

const data = await response.json();
console.log(data.anaellaPostId);
```
