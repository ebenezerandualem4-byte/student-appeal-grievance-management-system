
import { NextRequest, NextResponse } from 'next/server';

const PROTECTED_PREFIXES = [
  '/dashboard',
  '/cases',
  '/profile',
  '/users',
  '/departments',
  '/categories',
  '/reports',
  '/iac',
  '/department',
  '/authority',
];

const AUTH_ROUTES = ['/login', '/register'];

/**
 * UX-only route guard based on cookie presence.
 * IMPORTANT: Do NOT rely on this middleware as a security control.
 * Backend JWT verification and RBAC authorization remain authoritative for all API calls.
 */
export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const hasSessionCookie = Boolean(
    request.cookies.get('accessToken')?.value ||
      request.cookies.get('refreshToken')?.value,
  );

  const isProtectedRoute = PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );

  if (pathname === '/' && hasSessionCookie) {
    return NextResponse.redirect(new URL('/dashboard', request.url));
  }

  if (isProtectedRoute && !hasSessionCookie) {
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('next', pathname);
    return NextResponse.redirect(loginUrl);
  }

  const isAuthRoute = AUTH_ROUTES.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`),
  );

  if (isAuthRoute && hasSessionCookie) {
    return NextResponse.redirect(new URL('/dashboard', request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/',
    '/dashboard/:path*',
    '/cases/:path*',
    '/profile/:path*',
    '/users/:path*',
    '/departments/:path*',
    '/categories/:path*',
    '/reports/:path*',
    '/iac/:path*',
    '/department/:path*',
    '/authority/:path*',
    '/login',
    '/register',
  ],
};
