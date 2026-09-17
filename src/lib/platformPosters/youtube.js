// PostHive — Complete YouTube poster (Resumable Chunked Upload)
// Following Google's best practices for the YouTube Data API v3.

import tinify from 'tinify';

/**
 * Compresses an image buffer using TinyPNG if it exceeds 2MB.
 * @param {ArrayBuffer} buffer - The raw image buffer
 * @param {string} contentType - The image MIME type
 * @returns {Promise<{ buffer: ArrayBuffer, contentType: string }>}
 */
async function compressIfNeeded(buffer, contentType) {
  const TWO_MB = 2 * 1024 * 1024;

  if (buffer.byteLength <= TWO_MB) {
    console.log(`Thumbnail is ${(buffer.byteLength / 1024).toFixed(1)}KB — no compression needed.`);
    return { buffer, contentType };
  }

  console.log(`Thumbnail is ${(buffer.byteLength / 1024 / 1024).toFixed(2)}MB — compressing with TinyPNG...`);

  tinify.key = process.env.TINIFY_API_KEY;

  const inputBuffer = Buffer.from(buffer);
  const compressed = await tinify.fromBuffer(inputBuffer).toBuffer();

  console.log(`✓ Compressed thumbnail: ${(buffer.byteLength / 1024 / 1024).toFixed(2)}MB → ${(compressed.byteLength / 1024).toFixed(1)}KB`);

  // TinyPNG always returns the same format, so contentType stays the same
  return { buffer: compressed.buffer.slice(compressed.byteOffset, compressed.byteOffset + compressed.byteLength), contentType };
}

/**
 * Main export for PostHive
 */
export async function postToYouTube(
  credentials,
  mediaUrl,
  titleOrCaption,
  description = null,
  thumbnailUrl = null,
  options = {}
) {
  const { clientId, clientSecret, refreshToken } = credentials;

  // Flexible argument handling for options
  let opts = options || {};
  let resolvedDescription = description;
  let resolvedThumbnail = thumbnailUrl;

  if (typeof description === 'object' && description !== null && !Array.isArray(description)) {
    opts = description;
    resolvedDescription = null;
    resolvedThumbnail = null;
  } else if (typeof thumbnailUrl === 'object' && thumbnailUrl !== null && !Array.isArray(thumbnailUrl)) {
    opts = thumbnailUrl;
    resolvedThumbnail = null;
  }

  // Handle backward compatibility where the 4th parameter passed from the UI composer is mediaType string (e.g. 'video/mp4')
  if (typeof resolvedDescription === 'string' && (resolvedDescription.includes('/') || resolvedDescription === 'video/mp4')) {
    resolvedDescription = null;
  }

  const { publishAt = null, privacyStatus = null, tags = null } = opts;

  let finalPrivacy = privacyStatus || 'public';
  let formattedPublishAt = null;

  if (publishAt) {
    const pubDate = new Date(publishAt);
    if (!isNaN(pubDate.getTime())) {
      formattedPublishAt = pubDate.toISOString();
      // YouTube Data API rule: Videos scheduled with publishAt MUST have privacyStatus = 'private'
      finalPrivacy = 'private';
    }
  }

  if (!clientId || !clientSecret || !refreshToken) {
    return { success: false, error: 'Missing YouTube OAuth credentials' };
  }

  try {
    // Step 1: Exchange refresh token for access token
    console.log('Refreshing YouTube access token...');
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        refresh_token: refreshToken,
        grant_type: 'refresh_token',
      }),
    });

    const tokenData = await tokenRes.json();
    if (!tokenRes.ok || tokenData.error) {
      return {
        success: false,
        error: `YouTube Auth Error: ${tokenData.error_description || tokenData.error}`,
      };
    }

    const accessToken = tokenData.access_token;

    // Step 2: Fetch the video file as binary
    console.log('Fetching video from storage...');
    const videoRes = await fetch(mediaUrl);
    if (!videoRes.ok) {
      return { success: false, error: 'Failed to fetch video file from storage' };
    }
    const videoBuffer = await videoRes.arrayBuffer();
    const videoSize = videoBuffer.byteLength;

    // Step 3: Initiate resumable upload
    console.log(`Initiating YouTube resumable upload (privacy: ${finalPrivacy}${formattedPublishAt ? `, scheduled: ${formattedPublishAt}` : ''})...`);
    const snippetTitle = resolvedDescription ? titleOrCaption : (titleOrCaption?.slice(0, 100) || 'PostHive Upload');
    const snippetDescription = resolvedDescription || titleOrCaption || '';

    let resolvedTags = [];
    if (Array.isArray(tags)) {
      resolvedTags = tags.map((t) => String(t).trim().replace(/^#/, '')).filter(Boolean);
    } else if (typeof tags === 'string' && tags.trim()) {
      resolvedTags = tags.split(',').map((t) => t.trim().replace(/^#/, '')).filter(Boolean);
    }

    const metadata = {
      snippet: {
        title: snippetTitle.slice(0, 100),
        description: snippetDescription,
        categoryId: '22', // Default: People & Blogs
        ...(resolvedTags.length > 0 && { tags: resolvedTags }),
      },
      status: {
        privacyStatus: finalPrivacy,
        selfDeclaredMadeForKids: false,
        ...(formattedPublishAt && { publishAt: formattedPublishAt }),
      },
    };

    const initRes = await fetch(
      'https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json; charset=UTF-8',
          'X-Upload-Content-Length': String(videoSize),
          'X-Upload-Content-Type': 'video/mp4',
        },
        body: JSON.stringify(metadata),
      }
    );

    if (!initRes.ok) {
      const err = await initRes.json();
      const errorMessage = err.error?.message || 'Initialization failed';
      if (errorMessage.includes('quota')) {
        return { success: false, error: 'YouTube API quota exceeded. Please try again tomorrow.' };
      }
      return { success: false, error: `YouTube Init Error: ${errorMessage}` };
    }

    const uploadUrl = initRes.headers.get('location');
    if (!uploadUrl) {
      return { success: false, error: 'No upload session URL returned from YouTube' };
    }

    // Step 4: Upload the video bytes in chunks (Multiple of 256KB)
    console.log('Transferring video to YouTube in chunks...');
    const CHUNK_SIZE = 5 * 1024 * 1024; // 5 MB chunks (must be multiple of 256KB)
    const totalChunks = Math.ceil(videoSize / CHUNK_SIZE);

    for (let i = 0; i < totalChunks; i++) {
      const start = i * CHUNK_SIZE;
      const end = Math.min(start + CHUNK_SIZE, videoSize);
      const chunk = videoBuffer.slice(start, end);

      console.log(`Uploading YouTube chunk ${i + 1}/${totalChunks} (${chunk.byteLength} bytes)...`);

      const uploadRes = await fetch(uploadUrl, {
        method: 'PUT',
        headers: {
          'Content-Type': 'video/mp4',
          'Content-Length': String(chunk.byteLength),
          'Content-Range': `bytes ${start}-${end - 1}/${videoSize}`,
        },
        body: chunk,
      });

      // 308 Resume Incomplete is expected for intermediate chunks
      if (uploadRes.status === 308) {
        continue;
      }

      // Success (final chunk)
      if (uploadRes.ok) {
        const finalData = await uploadRes.json();
        const videoId = finalData.id;

        // Step 5: Upload Custom Thumbnail if provided
        if (thumbnailUrl) {
          try {
            console.log(`Fetching custom thumbnail from: ${thumbnailUrl}`);
            const thumbRes = await fetch(thumbnailUrl);

            if (!thumbRes.ok) {
              console.warn(`[YouTube Poster] Failed to fetch thumbnail image: ${thumbRes.status}`);
            } else {
              const rawThumbBuffer = await thumbRes.arrayBuffer();
              const rawContentType = thumbRes.headers.get('content-type') || 'image/jpeg';

              // Compress thumbnail if it exceeds 2MB
              const { buffer: thumbBuffer, contentType } = await compressIfNeeded(rawThumbBuffer, rawContentType);

              console.log(`Uploading thumbnail for video ${videoId} (${(thumbBuffer.byteLength / 1024).toFixed(1)}KB)...`);
              const thumbUploadRes = await fetch(
                `https://www.googleapis.com/upload/youtube/v3/thumbnails/set?videoId=${videoId}&uploadType=media`,
                {
                  method: 'POST',
                  headers: {
                    Authorization: `Bearer ${accessToken}`,
                    'Content-Type': contentType,
                  },
                  body: thumbBuffer,
                }
              );

              if (thumbUploadRes.ok) {
                console.log('✓ Custom thumbnail uploaded successfully!');
              } else {
                const errText = await thumbUploadRes.text();
                console.warn(`[YouTube Poster] Custom thumbnail upload failed: ${errText}`);
              }
            }
          } catch (thumbErr) {
            console.warn('[YouTube Poster] Failed to set custom thumbnail:', thumbErr.message);
          }
        }

        return {
          success: true,
          postId: videoId,
          scheduledOnYouTube: !!formattedPublishAt,
          publishAt: formattedPublishAt,
          privacyStatus: finalPrivacy,
        };
      }

      // Error
      const errorData = await uploadRes.json();
      return {
        success: false,
        error: errorData.error?.message || `Upload failed at chunk ${i + 1}`,
      };
    }

    return { success: false, error: 'Upload ended prematurely' };
  } catch (err) {
    console.error('YouTube Poster Error:', err);
    return { success: false, error: err.message || 'YouTube API error' };
  }
}