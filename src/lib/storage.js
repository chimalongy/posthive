import { S3Client, PutObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

const r2Client = new S3Client({
  region: 'auto',
  endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY_ID || '',
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY || '',
  },
});

const BUCKET_NAME = process.env.R2_BUCKET_NAME || 'posthive';
export const PUBLIC_URL = (process.env.NEXT_PUBLIC_R2_PUBLIC_URL || '').replace(/\/$/, '');

/**
 * Generate a presigned PUT URL for direct browser-to-R2 upload
 * @param {string} path - Storage path/key (e.g. "userId/timestamp_filename.jpg")
 * @param {string} contentType - MIME type of the file
 * @returns {Promise<string>} Presigned URL
 */
export async function getPresignedUploadUrl(path, contentType) {
  const command = new PutObjectCommand({
    Bucket: BUCKET_NAME,
    Key: path,
    ContentType: contentType,
  });

  // URL will expire in 15 minutes (900 seconds)
  const presignedUrl = await getSignedUrl(r2Client, command, { expiresIn: 900 });
  return presignedUrl;
}

/**
 * Upload a file to Cloudflare R2
 * @param {Buffer} fileBuffer - File content in buffer format
 * @param {string} path - Storage path/key (e.g. "userId/timestamp_filename.jpg")
 * @param {string} contentType - MIME type of the file
 * @returns {Promise<string>} Public URL of the uploaded file
 */
export async function uploadToR2(fileBuffer, path, contentType) {
  const command = new PutObjectCommand({
    Bucket: BUCKET_NAME,
    Key: path,
    Body: fileBuffer,
    ContentType: contentType,
  });

  await r2Client.send(command);
  
  return `${PUBLIC_URL}/${path}`;
}

/**
 * Delete one or more files from Cloudflare R2
 * @param {string[]} paths - Array of storage paths/keys to delete
 */
export async function deleteFromR2(paths) {
  if (!paths || paths.length === 0) return;
  
  const deletePromises = paths.map(async (path) => {
    try {
      const command = new DeleteObjectCommand({
        Bucket: BUCKET_NAME,
        Key: path,
      });
      await r2Client.send(command);
    } catch (err) {
      console.error(`Failed to delete key ${path} from R2:`, err);
    }
  });
  
  await Promise.all(deletePromises);
}
