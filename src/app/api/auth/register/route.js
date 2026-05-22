import { query } from '@/lib/db';
import { hashPassword } from '@/lib/auth';
import { sendVerificationEmail } from '@/lib/email';
import crypto from 'crypto';

export async function POST(request) {
  try {
    const { email, password, fullName } = await request.json();

    if (!email || !password || !fullName) {
      return Response.json({ error: 'Missing required fields' }, { status: 400 });
    }

    const trimmedEmail = email.trim().toLowerCase();

    // 1. Check if user already exists
    const checkUser = await query('SELECT id FROM users WHERE email = $1', [trimmedEmail]);
    if (checkUser.rows.length > 0) {
      return Response.json({ error: 'Email already registered' }, { status: 400 });
    }

    // 2. Hash password & generate verification token/code
    const hashedPassword = hashPassword(password);
    const verificationToken = crypto.randomBytes(32).toString('hex');
    const verificationCode = Math.floor(100000 + Math.random() * 900000).toString();

    // 3. Create user and profile in transaction (done sequentially here)
    const userResult = await query(
      `INSERT INTO users (email, password_hash, verification_token, verification_code) 
       VALUES ($1, $2, $3, $4) RETURNING id`,
      [trimmedEmail, hashedPassword, verificationToken, verificationCode]
    );
    const userId = userResult.rows[0].id;

    await query(
      'INSERT INTO profiles (id, email, full_name) VALUES ($1, $2, $3)',
      [userId, trimmedEmail, fullName.trim()]
    );

    // 4. Send verification email
    await sendVerificationEmail(trimmedEmail, fullName, verificationToken, verificationCode);

    return Response.json({ 
      success: true, 
      message: 'Registration successful! Please check your email to verify your account.' 
    });

  } catch (err) {
    console.error('Registration Error:', err);
    return Response.json({ error: err.message || 'Internal Server Error' }, { status: 500 });
  }
}
