# Posting to YouTube

PostHive uploads videos directly through the YouTube Data API v3.

## Google OAuth Setup

1. Create a Google Cloud project.
2. Enable the YouTube Data API v3.
3. Create an OAuth 2.0 Web application client.
4. Add `https://your-domain.com/api/youtube/callback` as an authorized redirect URI.
5. In PostHive, open **Dashboard → Platforms → YouTube**.
6. Enter the Google OAuth Client ID and Client Secret, then authorize the YouTube channel.

PostHive requests offline YouTube upload access and stores the refresh token in the connected-platform credentials.

## POST /api/publish

YouTube requires a public video URL.

```json
{
  "platform": "youtube",
  "media_url": "https://example.com/video.mp4",
  "post_title": "My YouTube Video",
  "description": "Video description",
  "thumbnail_url": "https://example.com/thumbnail.jpg",
  "privacy_status": "public",
  "tags": ["posthive", "video"],
  "category_id": "22",
  "made_for_kids": false,
  "ai_generated": false
}
```

## Scheduling

Add `scheduled_at` to schedule the upload:

```json
{
  "platform": "youtube",
  "media_url": "https://example.com/video.mp4",
  "post_title": "Scheduled video",
  "description": "Scheduled with YouTube Data API v3",
  "scheduled_at": "2026-10-10T15:00:00Z",
  "privacy_status": "public"
}
```

PostHive uses QStash for the delayed delivery, then calls YouTube Data API v3 at the scheduled time. YouTube requires scheduled videos to remain private until their publish time.

## Parameters

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `media_url` | string | Yes | Public HTTPS video URL |
| `post_title` | string | Yes | YouTube title, maximum 100 characters |
| `description` | string | No | YouTube description |
| `thumbnail_url` | string | No | JPEG or PNG thumbnail URL |
| `privacy_status` | string | No | `public`, `unlisted`, or `private` |
| `tags` | string[] or string | No | YouTube tags |
| `category_id` | string | No | YouTube category ID |
| `made_for_kids` | boolean | No | YouTube child-directed designation |
| `ai_generated` | boolean | No | Synthetic media declaration |
| `scheduled_at` | string | No | ISO-8601 publication time |
