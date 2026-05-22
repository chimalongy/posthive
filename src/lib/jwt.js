import { SignJWT, jwtVerify } from 'jose';

const JWT_SECRET_STRING = process.env.JWT_SECRET || 'posthive_fallback_secret_key_at_least_32_characters';
const JWT_SECRET = new TextEncoder().encode(JWT_SECRET_STRING);

/**
 * Sign a JWT session token for a user (runs in Edge or Node)
 */
export async function createSessionToken(payload) {
  return await new SignJWT(payload)
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('7d')
    .sign(JWT_SECRET);
}

/**
 * Verify a JWT session token (runs in Edge or Node)
 */
export async function verifySessionToken(token) {
  try {
    const { payload } = await jwtVerify(token, JWT_SECRET);
    return payload;
  } catch (error) {
    return null;
  }
}
