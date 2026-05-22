import { query } from '@/lib/db';
import { sendWelcomeEmail } from '@/lib/email';
import { NextResponse } from 'next/server';

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const token = searchParams.get('token');
  
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000').replace(/\/$/, '');

  if (!token) {
    return NextResponse.redirect(`${appUrl}/login?error=Missing+verification+token`);
  }

  try {
    // 1. Fetch user by token
    const userRes = await query(
      'SELECT id, email FROM users WHERE verification_token = $1',
      [token]
    );

    if (userRes.rows.length === 0) {
      return NextResponse.redirect(`${appUrl}/login?error=Invalid+or+expired+verification+token`);
    }

    const user = userRes.rows[0];

    // 2. Fetch full name
    const profileRes = await query(
      'SELECT full_name FROM profiles WHERE id = $1',
      [user.id]
    );
    const fullName = profileRes.rows[0]?.full_name || '';

    // 3. Mark user as verified
    await query(
      `UPDATE users 
       SET is_verified = TRUE, verification_token = NULL, verification_code = NULL 
       WHERE id = $1`,
      [user.id]
    );

    // 4. Send Welcome Email
    try {
      await sendWelcomeEmail(user.email, fullName);
    } catch (emailErr) {
      console.error('Failed to send welcome email:', emailErr);
    }

    return NextResponse.redirect(`${appUrl}/login?verified=true`);

  } catch (err) {
    console.error('Verification Error:', err);
    return NextResponse.redirect(`${appUrl}/login?error=An+unexpected+error+occurred`);
  }
}

// POST endpoint to verify using code
export async function POST(request) {
  try {
    const { email, code } = await request.json();

    if (!email || !code) {
      return Response.json({ error: 'Email and verification code are required' }, { status: 400 });
    }

    const trimmedEmail = email.trim().toLowerCase();

    // 1. Fetch user by email and code
    const userRes = await query(
      'SELECT id, email FROM users WHERE email = $1 AND verification_code = $2',
      [trimmedEmail, code.trim()]
    );

    if (userRes.rows.length === 0) {
      return Response.json({ error: 'Invalid verification code' }, { status: 400 });
    }

    const user = userRes.rows[0];

    // 2. Fetch profile name
    const profileRes = await query(
      'SELECT full_name FROM profiles WHERE id = $1',
      [user.id]
    );
    const fullName = profileRes.rows[0]?.full_name || '';

    // 3. Mark user as verified
    await query(
      `UPDATE users 
       SET is_verified = TRUE, verification_token = NULL, verification_code = NULL 
       WHERE id = $1`,
      [user.id]
    );

    // 4. Send Welcome Email
    try {
      await sendWelcomeEmail(user.email, fullName);
    } catch (emailErr) {
      console.error('Failed to send welcome email:', emailErr);
    }

    return Response.json({ success: true, message: 'Account verified successfully!' });

  } catch (err) {
    console.error('Verification Code POST Error:', err);
    return Response.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
