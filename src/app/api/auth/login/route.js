import { query } from '@/lib/db';
import { verifyPassword, createSessionToken } from '@/lib/auth';
import { cookies } from 'next/headers';

export async function POST(request) {
  try {
    const { email, password } = await request.json();

    if (!email || !password) {
      return Response.json({ error: 'Email and password are required' }, { status: 400 });
    }

    const trimmedEmail = email.trim().toLowerCase();

    // 1. Fetch user by email
    const userRes = await query(
      'SELECT id, email, password_hash, is_verified FROM users WHERE email = $1',
      [trimmedEmail]
    );

    if (userRes.rows.length === 0) {
      return Response.json({ error: 'Invalid email or password' }, { status: 400 });
    }

    const user = userRes.rows[0];

    // 2. Verify password
    const isPasswordCorrect = verifyPassword(password, user.password_hash);
    if (!isPasswordCorrect) {
      return Response.json({ error: 'Invalid email or password' }, { status: 400 });
    }

    // 3. Verify user verification status
    if (!user.is_verified) {
      return Response.json({ 
        error: 'Please verify your email address. We sent a verification link when you registered.' 
      }, { status: 403 });
    }

    // 4. Retrieve profile full name
    const profileRes = await query(
      'SELECT full_name FROM profiles WHERE id = $1',
      [user.id]
    );
    const fullName = profileRes.rows[0]?.full_name || '';

    // 5. Create session token
    const token = await createSessionToken({ 
      id: user.id, 
      email: user.email,
      fullName 
    });

    // 6. Set HttpOnly cookie
    const cookieStore = await cookies();
    cookieStore.set('posthive_session', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 60 * 60 * 24 * 7, // 7 days
      path: '/',
    });

    return Response.json({ 
      success: true, 
      user: { id: user.id, email: user.email, fullName } 
    });

  } catch (err) {
    console.error('Login Error:', err);
    return Response.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
