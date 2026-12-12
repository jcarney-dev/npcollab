// Set-Cookie lines for the session cookie in its two forms: host-only (as
// before Stage 3) and domain-wide (Domain=.npcollab.com, only when
// SUBDOMAINS_ENABLED is on and the request is to an npcollab.com host).
//
// NextResponse.cookies keeps one cookie per name, so it can't set or clear
// both forms of npcollab_session in one response. These helpers build raw
// header lines to append with response.headers.append('Set-Cookie', …), after
// any response.cookies.set() calls (a later cookies.set() rewrites the header
// and would drop them).
//
// Order matters: some browsers treat the host-only and domain-wide cookie on
// npcollab.com as the same slot, so a clear must come before the set it
// would otherwise undo.
//
// Pure: no Next.js imports, so the proxy, route handlers and tests can use it.

import { PRODUCTION_COOKIE_DOMAIN, isProductionHost } from './hosts';

export const SESSION_COOKIE = 'npcollab_session';

/**
 * Set alongside a domain-wide session cookie. A session cookie without it
 * is still the old host-only form, which the proxy upgrades on npcollab.com
 * so the member stays logged in on the subdomains too.
 */
export const DOMAIN_SESSION_MARKER = 'npcollab_sd';

interface CookieLine {
  name: string;
  value: string;
  maxAge: number;
  domain?: string;
  secure: boolean;
}

export function isSecureCookieEnv(): boolean {
  return process.env.NODE_ENV === 'production';
}

/** One Set-Cookie line: always Path=/, HttpOnly and SameSite=Lax, like the existing cookie. */
export function serializeCookie({ name, value, maxAge, domain, secure }: CookieLine): string {
  const parts = [`${name}=${encodeURIComponent(value)}`, 'Path=/', `Max-Age=${Math.max(0, Math.floor(maxAge))}`];
  if (maxAge <= 0) parts.push('Expires=Thu, 01 Jan 1970 00:00:00 GMT');
  if (domain) parts.push(`Domain=${domain}`);
  parts.push('HttpOnly');
  if (secure) parts.push('Secure');
  parts.push('SameSite=Lax');
  return parts.join('; ');
}

function clear(name: string, secure: boolean, domain?: string): string {
  return serializeCookie({ name, value: '', maxAge: 0, domain, secure });
}

/**
 * The session cookie lines for a login response, in order, or null when the
 * response should set the cookie exactly as before Stage 3
 * (response.cookies.set(sessionCookieOptions(…))): that is, on localhost,
 * previews and any host that isn't npcollab.com.
 * - Domain-wide (switch on, npcollab.com host): expire any old host-only
 *   cookie, then set the domain-wide cookie and the marker.
 * - npcollab.com host with the switch off (e.g. after a rollback): expire any
 *   domain-wide cookie and marker left from when it was on, then set the
 *   host-only cookie as before.
 */
export function loginCookieLines(opts: {
  host: string | null | undefined;
  domain: string | undefined;
  token: string;
  maxAge: number;
  secure: boolean;
}): string[] | null {
  const { host, domain, token, maxAge, secure } = opts;
  if (domain) {
    return [
      clear(SESSION_COOKIE, secure),
      serializeCookie({ name: SESSION_COOKIE, value: token, maxAge, domain, secure }),
      serializeCookie({ name: DOMAIN_SESSION_MARKER, value: '1', maxAge, domain, secure }),
    ];
  }
  if (isProductionHost(host)) {
    return [
      ...domainWideClearLines(host, secure),
      serializeCookie({ name: SESSION_COOKIE, value: token, maxAge, secure }),
    ];
  }
  return null;
}

/**
 * Lines that expire the domain-wide session cookie and its marker. Only on
 * npcollab.com hosts (elsewhere there is nothing to clear), and whatever the
 * switch says, so logging out still works after a rollback.
 */
export function domainWideClearLines(host: string | null | undefined, secure: boolean): string[] {
  return isProductionHost(host)
    ? [clear(SESSION_COOKIE, secure, PRODUCTION_COOKIE_DOMAIN), clear(DOMAIN_SESSION_MARKER, secure, PRODUCTION_COOKIE_DOMAIN)]
    : [];
}

/**
 * Lines that move an existing host-only session to the domain-wide form,
 * keeping the same token and its remaining lifetime.
 */
export function upgradeSessionLines(token: string, remainingSeconds: number, secure: boolean): string[] {
  return [
    clear(SESSION_COOKIE, secure),
    serializeCookie({ name: SESSION_COOKIE, value: token, maxAge: remainingSeconds, domain: PRODUCTION_COOKIE_DOMAIN, secure }),
    serializeCookie({ name: DOMAIN_SESSION_MARKER, value: '1', maxAge: remainingSeconds, domain: PRODUCTION_COOKIE_DOMAIN, secure }),
  ];
}
