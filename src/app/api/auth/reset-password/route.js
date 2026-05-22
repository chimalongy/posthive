import { query } from '@/lib/db';
import { hashPassword } from '@/lib/auth';

export async function POST(request) {
  try {
    const { token, password } = await request.json();

    if (!token || !password) {
      return Response.json({ error: 'Token and new password are required' }, { status: 400 });
    }

    if (password.length < 6) {
      return Response.json({ error: 'Password must be at least 6 characters' }, { status: 400 });
    }

    // 1. Fetch user by token and verify expiration
    const userRes = await query(
      `SELECT id FROM users 
       WHERE reset_token = $1 AND reset_token_expires > NOW()`,
      [token]
    );

    if (userRes.rows.length === 0) {
      return Response.json({ error: 'Invalid or expired password reset link' }, { status: 400 });
    }

    const userId = userRes.rows[0].id;

    // 2. Hash new password
    const hashedPassword = hashPassword(password);

    // 3. Update database record
    await query(
      `UPDATE users 
       SET password_hash = $1, reset_token = NULL, reset_token_expires = NULL 
       WHERE id = $2`,
      [hashedPassword, userId]
    );

    return Response.json({ 
      success: true, 
      message: 'Your password has been successfully reset! You can now log in.' 
    });

  } catch (err) {
    console.error('Reset Password Error:', err);
    return Response.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
