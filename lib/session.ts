import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';
import type { NextRequest } from 'next/server';

const SESSION_COOKIE = 'npcollab_session';
const SESSION_MAX_AGE = 60 * 60 * 24 * 7; // 7 days in seconds
const REMEMBERED_SESSION_MAX_AGE = 60 * 60 * 24 * 30; // 30 days in seconds

/**
 * Session length in seconds. "Remember this device" gives 30 days, otherwise
 * 7 days. Admin sessions are always capped at 7 days.
 */
export function sessionMaxAge(role: string, remember: boolean): number {
  if (role === 'admin') return SESSION_MAX_AGE;
  return remember ? REMEMBERED_SESSION_MAX_AGE : SESSION_MAX_AGE;
}

function getSecret(): Uint8Array {
  const secret = process.env.ACCESS_COOKIE_SECRET;
  if (!secret) throw new Error('ACCESS_COOKIE_SECRET env var is not set');
  return new TextEncoder().encode(secret);
}

export interface SessionPayload {
  userId: string;
  email: string;
  role: string;
  [key: string]: unknown;
}

export async function createSessionToken(
  payload: SessionPayload,
  maxAgeSeconds: number = SESSION_MAX_AGE,
): Promise<string> {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(`${maxAgeSeconds}s`)
    .sign(getSecret());
}

export async function verifySessionToken(token: string): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getSecret());
    return payload as unknown as SessionPayload;
  } catch {
    return null;
  }
}

export async function getSession(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  return verifySessionToken(token);
}

// Host-only (no Domain) session cookie, as before Stage 3. The domain-wide
// form used with subdomains is built in lib/session-cookies.ts.
export function sessionCookieOptions(token: string, maxAgeSeconds: number = SESSION_MAX_AGE) {
  return {
    name: SESSION_COOKIE,
    value: token,
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax' as const,
    maxAge: maxAgeSeconds,
    path: '/',
  };
}

export const SESSION_COOKIE_NAME = SESSION_COOKIE;

/**
 * Shared admin auth helper for API route handlers.
 * Requires a valid npcollab_session JWT with role === 'admin'.
 */
export async function requireAdmin(req: NextRequest): Promise<boolean> {
  const sessionToken = req.cookies.get(SESSION_COOKIE)?.value;
  if (!sessionToken) return false;
  const session = await verifySessionToken(sessionToken);
  return session?.role === 'admin';
}
