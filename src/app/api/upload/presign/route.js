import { getSessionUser } from '@/lib/auth';
import { getPresignedUploadUrl, PUBLIC_URL } from '@/lib/storage';

export async function POST(request) {
  try {
    // 1. Authenticate user
    const user = await getSessionUser();
    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // 2. Parse request JSON
    const { fileName, fileType } = await request.json();
    if (!fileName || !fileType) {
      return Response.json({ error: 'Missing fileName or fileType' }, { status: 400 });
    }

    // 3. Generate unique R2 path and public URL
    const timestamp = Date.now();
    // Normalize fileName to avoid spaces/weird characters in the S3 Key if needed
    const safeFileName = fileName.replace(/\s+/g, '_');
    const bucketPath = `${user.id}/${timestamp}_${safeFileName}`;
    const publicUrl = `${PUBLIC_URL}/${bucketPath}`;

    // 4. Generate the presigned URL
    const presignedUrl = await getPresignedUploadUrl(bucketPath, fileType);

    // 5. Return upload payload details to the client
    return Response.json({
      presignedUrl,
      bucketPath,
      publicUrl,
    });

  } catch (err) {
    console.error('Presign URL generation error:', err);
    return Response.json({ error: err.message || 'Failed to generate secure upload URL' }, { status: 500 });
  }
}
