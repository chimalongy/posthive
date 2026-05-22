import { query } from '@/lib/db';
import { sendPasswordResetEmail } from '@/lib/email';
import crypto from 'crypto';

export async function POST(request) {
  try {
    const { email } = await request.json();

    if (!email) {
      return Response.json({ error: 'Email is required' }, { status: 400 });
    }

    const trimmedEmail = email.trim().toLowerCase();

    // 1. Fetch user to check existence
    const userRes = await query('SELECT id FROM users WHERE email = $1', [trimmedEmail]);
    
    // Developer Note: For security, we return a successful response even if the email doesn't exist.
    // This prevents user enumeration attacks.
    if (userRes.rows.length > 0) {
      // 2. Generate reset token & expiry (1 hour from now)
      const resetToken = crypto.randomBytes(32).toString('hex');
      const resetExpires = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

      // 3. Save to database
      await query(
        `UPDATE users 
         SET reset_token = $1, reset_token_expires = $2 
         WHERE email = $3`,
        [resetToken, resetExpires, trimmedEmail]
      );

      // 4. Send email
      await sendPasswordResetEmail(trimmedEmail, resetToken);
    }

    return Response.json({ 
      success: true, 
      message: 'If the email is registered, a password reset link has been sent.' 
    });

  } catch (err) {
    console.error('Forgot Password Error:', err);
    return Response.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
