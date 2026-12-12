import type { NextConfig } from 'next';
import { securityHeadersEnabled } from './lib/csp';

// Standard security headers for every host, sent whenever the CSP is on (see
// lib/csp.ts: off unless SUBDOMAINS_ENABLED or CSP_MODE says otherwise). The
// Content Security Policy itself is set per request in proxy.ts, because it
// carries a fresh nonce.
const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), browsing-topics=()' },
];

const nextConfig: NextConfig = {
  // No basePath - deployed at root on Vercel
  env: {
    NEXT_PUBLIC_TURNSTILE_SITE_KEY: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY,
  },
  async headers() {
    return securityHeadersEnabled() ? [{ source: '/:path*', headers: securityHeaders }] : [];
  },
};

export default nextConfig;