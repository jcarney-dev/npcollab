// Content Security Policy, built per request in proxy.ts with a fresh nonce
// (the Next.js 16 nonce pattern: Next.js reads the nonce from the CSP request
// header and adds it to its own scripts).
//
// CSP_MODE (server-side env var):
//   report-only  send Content-Security-Policy-Report-Only: the browser
//                reports problems in the console but blocks nothing
//   enforce      send Content-Security-Policy: violations are blocked
//   off          no CSP header at all
// Unset: report-only when SUBDOMAINS_ENABLED is on, otherwise off, so with
// neither variable set the site is served exactly as before Stage 3.
//
// The standard security headers in next.config.ts follow the same switch:
// sent whenever the CSP is not off.
//
// Both are read at build time as well (next.config.ts headers, and whether
// the root layout reads the nonce), so change them with a redeploy.
// Pure: no Next.js imports.

import { SPACE_SITES, siteOrigins, classifyHost, subdomainsEnabled } from './hosts';

export type CspMode = 'enforce' | 'report-only' | 'off';

export function cspMode(env: Record<string, string | undefined> = process.env): CspMode {
  const v = env.CSP_MODE?.trim().toLowerCase();
  if (v === 'enforce' || v === 'report-only' || v === 'off') return v;
  return subdomainsEnabled(env) ? 'report-only' : 'off';
}

/** Standard security headers (next.config.ts) go out whenever the CSP is on. */
export function securityHeadersEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return cspMode(env) !== 'off';
}

export function cspHeaderName(mode: CspMode): string {
  return mode === 'enforce' ? 'Content-Security-Policy' : 'Content-Security-Policy-Report-Only';
}

/** A fresh base64 nonce (Web Crypto, so it works in any runtime). */
export function createNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}

/**
 * The policy. Scripts need the nonce ('strict-dynamic' lets those scripts
 * load others, such as Turnstile's loader). Inline style attributes are used
 * throughout the app, so styles allow 'unsafe-inline' (style injection can't
 * run script). Forms may post to our own hosts (logout from a subdomain posts
 * to npcollab.com).
 */
export function buildCsp(opts: { nonce: string; host: string | null | undefined; dev: boolean }): string {
  const { nonce, host, dev } = opts;

  const family = classifyHost(host).family;
  const ownOrigins = family
    ? (() => {
        const o = siteOrigins(family);
        return [o.main, ...SPACE_SITES.map(s => o[s])];
      })()
    : [];

  const directives: Record<string, string[]> = {
    'default-src': ["'self'"],
    'script-src': ["'self'", `'nonce-${nonce}'`, "'strict-dynamic'", 'https:', ...(dev ? ["'unsafe-eval'"] : [])],
    'style-src': ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
    'font-src': ["'self'", 'data:', 'https://fonts.gstatic.com'],
    'img-src': ["'self'", 'data:', 'blob:', 'https:'],
    'connect-src': [
      "'self'",
      'https://cloud.umami.is',
      'https://api-gateway.umami.dev',
      'https://challenges.cloudflare.com',
      ...(dev ? ['ws:', 'wss:'] : []),
    ],
    'frame-src': ['https://challenges.cloudflare.com', 'https://cloud.umami.is', 'https://analytics.umami.is'],
    'worker-src': ["'self'", 'blob:'],
    'object-src': ["'none'"],
    'base-uri': ["'self'"],
    'form-action': ["'self'", ...ownOrigins],
    'frame-ancestors': ["'none'"],
  };

  const parts = Object.entries(directives).map(([k, v]) => `${k} ${v.join(' ')}`);
  if (!dev) parts.push('upgrade-insecure-requests');
  return parts.join('; ');
}
