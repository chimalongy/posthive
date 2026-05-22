import { getSessionUser } from '@/lib/auth';

export async function GET() {
  try {
    const user = await getSessionUser();
    if (!user) {
      return Response.json({ user: null });
    }
    return Response.json({ user });
  } catch (err) {
    console.error('Session retrieval error:', err);
    return Response.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
