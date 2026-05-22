import { NextResponse } from 'next/server';
import { verifySessionToken } from '@/lib/jwt';

export async function middleware(request) {
  const token = request.cookies.get('posthive_session')?.value;
  const session = token ? await verifySessionToken(token) : null;

  const { pathname } = request.nextUrl;

  const isAuthPage =
    pathname.startsWith('/login') || pathname.startsWith('/register');

  const isProtectedPage =
    pathname === '/dashboard' ||
    pathname.startsWith('/dashboard/');

  // Not logged in → trying to access protected page → redirect to login
  if (!session && isProtectedPage) {
    return NextResponse.redirect(new URL('/login', request.url));
  }

  // Already logged in → trying to access auth page → redirect to dashboard
  if (session && isAuthPage) {
    return NextResponse.redirect(new URL('/dashboard', request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/((?!api|_next/static|_next/image|favicon.ico).*)',
  ],
};
