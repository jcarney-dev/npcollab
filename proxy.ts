import { NextRequest, NextResponse } from 'next/server';
import { jwtVerify } from 'jose';
import { classifyHost, routeForHost, siteOrigins, subdomainsEnabled } from '@/lib/hosts';
import {
  DOMAIN_SESSION_MARKER,
  SESSION_COOKIE,
  domainWideClearLines,
  isSecureCookieEnv,
  upgradeSessionLines,
} from '@/lib/session-cookies';
import { buildCsp, createNonce, cspHeaderName, cspMode } from '@/lib/csp';

// ── Constants ─────────────────────────────────────────────────────────────────

// Routes that are fully public — no session required
const PUBLIC_PREFIXES = [
  '/login',
  '/request-access',
  '/auth/verify',
  '/about',
  '/support',
  '/advertise',
  '/employers',
  '/community/courses/submit',
  '/api/auth/',
  '/api/admin/users/approve',
  '/api/admin/users/reject',
  '/api/jobs/import',
  '/api/jobs/stripe-webhook',
  '/_next/',
  '/favicon',
];

// Routes that require a valid session
const PROTECTED_PREFIXES = [
  '/modules/',
  '/scope',
  '/assessment',
  '/clinical-essentials/',
  '/health-tech/',
  '/research/',
  '/business',
  '/community/',
  '/dashboard',
  '/profile/',
  '/mentoring',
];

// Admin-only routes
const ADMIN_PREFIXES = ['/admin'];

// An old host-only session is moved to the domain-wide cookie only if it has
// at least this long left; shorter ones simply run out.
const MIN_UPGRADE_SECONDS = 60;

// ── Helpers ───────────────────────────────────────────────────────────────────

function getSecret(): Uint8Array {
  const secret = process.env.ACCESS_COOKIE_SECRET;
  if (!secret) throw new Error('ACCESS_COOKIE_SECRET not set');
  return new TextEncoder().encode(secret);
}

interface SessionPayload {
  userId: string;
  email: string;
  role: string;
  exp?: number;
}

async function verifySession(token: string): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getSecret());
    return payload as unknown as SessionPayload;
  } catch {
    return null;
  }
}

function isPublic(pathname: string): boolean {
  if (pathname === '/') return true;
  return PUBLIC_PREFIXES.some(prefix => pathname.startsWith(prefix));
}

function requiresSession(pathname: string): boolean {
  return PROTECTED_PREFIXES.some(prefix => pathname.startsWith(prefix));
}

function requiresAdmin(pathname: string): boolean {
  return ADMIN_PREFIXES.some(prefix => pathname.startsWith(prefix));
}

/** Where the access checks send people: the main host when on a space host. */
interface GateUrls {
  login: (withRedirect: boolean) => URL;
  dashboard: () => URL;
}

function expireBadSession(res: NextResponse, host: string | null): NextResponse {
  res.cookies.delete(SESSION_COOKIE);
  for (const line of domainWideClearLines(host, isSecureCookieEnv())) res.headers.append('Set-Cookie', line);
  return res;
}

/**
 * The access checks, run on the path that will actually be served (after any
 * rewrite), so a crafted Host or X-Forwarded-Host header can't skip them.
 * Returns a redirect, or null to let the request through.
 */
async function gate(req: NextRequest, path: string, urls: GateUrls, host: string | null): Promise<NextResponse | null> {
  const go = (url: URL) => redirectTo(url, host);
  // Always allow public routes through
  if (isPublic(path)) return null;

  const token = req.cookies.get(SESSION_COOKIE)?.value;

  // ── Admin routes ──────────────────────────────────────────────────────────
  if (requiresAdmin(path)) {
    if (!token) return go(urls.login(true));

    const session = await verifySession(token);
    if (!session) return expireBadSession(go(urls.login(false)), host);

    if (session.role !== 'admin') return go(urls.dashboard());

    return null;
  }

  // ── Protected routes ──────────────────────────────────────────────────────
  if (requiresSession(path)) {
    if (!token) return go(urls.login(true));

    const session = await verifySession(token);
    if (!session) return expireBadSession(go(urls.login(false)), host);

    // Session is valid at the JWT level — active/approved checks happen in the page
    return null;
  }

  return null;
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}

/**
 * Redirect to another host. Local development only: Next.js treats a
 * Location on http://localhost:<port> as its own origin and makes it
 * relative, so record.localhost → localhost would redirect to itself. For
 * that one case (a *.localhost space host sending the browser to the main
 * localhost) answer with a page that moves on instead. npcollab.com hosts
 * always get a normal 307.
 */
function redirectTo(url: string | URL, host: string | null): NextResponse {
  const target = new URL(url);
  const info = classifyHost(host);
  if (subdomainsEnabled() && info.family && !info.family.production && info.label !== 'main' && target.hostname === 'localhost') {
    const href = escapeHtml(target.toString());
    return new NextResponse(
      `<!doctype html><meta http-equiv="refresh" content="0;url=${href}"><a href="${href}">Continue</a>`,
      { status: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } },
    );
  }
  return NextResponse.redirect(target);
}

// ── Proxy ─────────────────────────────────────────────────────────────────────

export async function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  // Only the Host header decides the space. X-Forwarded-Host is never read.
  const host = req.headers.get('host');
  const enabled = subdomainsEnabled();
  const route = routeForHost(host, pathname, search, enabled);

  if (route.action === 'redirect') return redirectTo(route.url, host);

  const info = classifyHost(host);
  const onSpaceHost = route.action === 'rewrite' && info.family !== null;
  const origins = info.family ? siteOrigins(info.family) : null;

  const urls: GateUrls = onSpaceHost && origins
    ? {
        // Log in on the main host, then come back to the clean URL on this host
        login: withRedirect => {
          const url = new URL('/login', origins.main);
          if (withRedirect) url.searchParams.set('redirect', `${origins[info.label]}${pathname}`);
          return url;
        },
        dashboard: () => new URL('/dashboard', origins.main),
      }
    : {
        login: withRedirect => {
          const url = new URL('/login', req.url);
          if (withRedirect) url.searchParams.set('redirect', route.path);
          return url;
        },
        dashboard: () => new URL('/dashboard', req.url),
      };

  const blocked = await gate(req, route.path, urls, host);
  if (blocked) return blocked;

  // ── Content Security Policy (nonce per request; see lib/csp.ts) ──────────
  const mode = cspMode();
  let csp: string | null = null;
  let requestInit: { request: { headers: Headers } } | undefined;
  if (mode !== 'off') {
    const nonce = createNonce();
    csp = buildCsp({ nonce, host, dev: process.env.NODE_ENV === 'development' });
    const requestHeaders = new Headers(req.headers);
    requestHeaders.set('x-nonce', nonce);
    requestHeaders.set(cspHeaderName(mode), csp);
    requestInit = { request: { headers: requestHeaders } };
  }

  let res: NextResponse;
  if (route.action === 'rewrite') {
    const url = req.nextUrl.clone();
    url.pathname = route.path;
    res = NextResponse.rewrite(url, requestInit);
  } else {
    res = requestInit ? NextResponse.next(requestInit) : NextResponse.next();
  }
  if (csp) res.headers.set(cspHeaderName(mode), csp);

  // ── Move an old host-only session to the domain-wide cookie ──────────────
  // Only on npcollab.com itself, only with the switch on, and only once (the
  // marker cookie says it's done). Same token, same expiry.
  if (enabled && info.family?.production && info.label === 'main' && !req.cookies.get(DOMAIN_SESSION_MARKER)) {
    const token = req.cookies.get(SESSION_COOKIE)?.value;
    if (token) {
      const session = await verifySession(token);
      const remaining = session?.exp ? session.exp - Math.floor(Date.now() / 1000) : 0;
      if (remaining >= MIN_UPGRADE_SECONDS) {
        for (const line of upgradeSessionLines(token, remaining, isSecureCookieEnv())) res.headers.append('Set-Cookie', line);
      }
    }
  }

  return res;
}

export const config = {
  matcher: [
    /*
     * Match all request paths EXCEPT:
     * - _next/static (static files)
     * - _next/image (image optimisation)
     * - favicon.ico
     * - public folder files (images, etc.)
     */
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
};
