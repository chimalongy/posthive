import crypto from 'crypto';
import { cookies } from 'next/headers';
import { createSessionToken, verifySessionToken } from './jwt';

// Re-export JWT functions for convenience
export { createSessionToken, verifySessionToken };

/**
 * Hash a password using scrypt
 */
export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

/**
 * Verify a password against a stored hash
 */
export function verifyPassword(password, storedPassword) {
  try {
    const [salt, hash] = storedPassword.split(':');
    const verifyHash = crypto.scryptSync(password, salt, 64).toString('hex');
    return hash === verifyHash;
  } catch (e) {
    return false;
  }
}

/**
 * Get the currently authenticated user session from cookies
 */
export async function getSessionUser() {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get('posthive_session')?.value;
    if (!token) return null;
    return await verifySessionToken(token);
  } catch (error) {
    console.error('Failed to retrieve session user:', error);
    return null;
  }
}
