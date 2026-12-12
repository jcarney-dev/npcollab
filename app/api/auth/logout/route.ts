import { NextRequest, NextResponse } from 'next/server';
import { SESSION_COOKIE_NAME } from '@/lib/session';
import { classifyHost, hostLinksFor, siteOrigins, subdomainsEnabled } from '@/lib/hosts';
import { domainWideClearLines, isSecureCookieEnv } from '@/lib/session-cookies';

/**
 * POST /api/auth/logout
 *
 * - fetch() from a page on this host (as before): JSON { success: true }.
 * - A form POST from one of our space subdomains (record.npcollab.com etc.)
 *   to npcollab.com: clears the cookies, then 303 to /login. Logging out
 *   from a subdomain goes through the main host so the old host-only cookie
 *   on npcollab.com is cleared too.
 *
 * Clears the host-only session (as before) and, on any npcollab.com host,
 * the domain-wide session and its marker, whether or not subdomains are on,
 * so a stale cookie can't survive a rollback.
 */
export async function POST(req: NextRequest) {
  const host = req.headers.get('host');
  const contentType = req.headers.get('content-type') ?? '';
  const isForm = contentType.startsWith('application/x-www-form-urlencoded') || contentType.startsWith('multipart/form-data');

  let res: NextResponse;
  if (isForm) {
    // Only our own pages may post the logout form
    const links = hostLinksFor(host, subdomainsEnabled());
    const family = classifyHost(host).family;
    const origin = req.headers.get('origin');
    const allowed = links.enabled && family ? Object.values(siteOrigins(family)) : [];
    if (!origin || !allowed.includes(origin)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    res = NextResponse.redirect(new URL('/login', links.origins?.main ?? req.url), 303);
  } else {
    res = NextResponse.json({ success: true });
  }

  const cookieBase = {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax' as const,
    maxAge: 0,
    path: '/',
  };

  // Clear all auth cookies
  res.cookies.set({ name: SESSION_COOKIE_NAME, value: '', ...cookieBase });
  res.cookies.set({ name: 'npcollab_admin',   value: '', ...cookieBase });
  res.cookies.set({ name: 'npcollab_access',  value: '', ...cookieBase });

  // After the cookies.set() calls above, which would otherwise drop these lines
  for (const line of domainWideClearLines(host, isSecureCookieEnv())) res.headers.append('Set-Cookie', line);

  return res;
}
