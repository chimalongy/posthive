import { cookies } from 'next/headers';

export async function POST() {
  try {
    const cookieStore = await cookies();
    cookieStore.set('posthive_session', '', { maxAge: 0, path: '/' });
    return Response.json({ success: true, message: 'Logged out successfully' });
  } catch (err) {
    console.error('Logout Error:', err);
    return Response.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
