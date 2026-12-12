// proxy.ts with crafted requests: Host and X-Forwarded-Host spoofing, gating
// on the rewritten path, canonical redirects and the cookie upgrade.
// Uses a throwaway signing secret; no database, no network. Run with: npm test
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { SignJWT } from 'jose';
import { NextRequest } from 'next/server';
// The proxy reads the secret when it verifies a token, not at import
import { proxy } from '../proxy';

process.env.ACCESS_COOKIE_SECRET = 'unit-test-secret-not-used-anywhere-else-000000';
const secret = new TextEncoder().encode(process.env.ACCESS_COOKIE_SECRET);

async function token(role: 'admin' | 'user', seconds = 3600): Promise<string> {
  return new SignJWT({ userId: `u-${role}`, email: `${role}@example.invalid`, role })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(`${seconds}s`)
    .sign(secret);
}

function request(url: string, headers: Record<string, string> = {}): NextRequest {
  const u = new URL(url);
  return new NextRequest(url, { headers: { host: u.host, ...headers } });
}

const rewriteOf = (res: Response) => res.headers.get('x-middleware-rewrite');
const location = (res: Response) => res.headers.get('location');
const setCookies = (res: Response) => res.headers.getSetCookie();

beforeEach(() => {
  delete process.env.SUBDOMAINS_ENABLED;
  delete process.env.CSP_MODE;
});

// ── Switch off ───────────────────────────────────────────────────────────────

test('off: a space host is served as the main host (no rewrite, no redirect)', async () => {
  const res = await proxy(request('https://record.npcollab.com/cpd'));
  assert.equal(rewriteOf(res), null);
  assert.equal(location(res), null);
  assert.equal(res.headers.get('x-middleware-next'), '1');
});

test('off: /record stays on npcollab.com', async () => {
  const res = await proxy(request('https://npcollab.com/record/cpd'));
  assert.equal(location(res), null);
  assert.equal(rewriteOf(res), null);
});

test('off: admin without a session goes to /login on the same host, as before', async () => {
  const res = await proxy(request('http://localhost:3000/admin'));
  assert.equal(location(res), 'http://localhost:3000/login?redirect=%2Fadmin');
});

test('off: no cookie is upgraded', async () => {
  const res = await proxy(request('https://npcollab.com/', { cookie: `npcollab_session=${await token('user')}` }));
  assert.deepEqual(setCookies(res), []);
});

// ── Switch on: routing ───────────────────────────────────────────────────────

test('on: record host rewrites clean paths into /record', async () => {
  process.env.SUBDOMAINS_ENABLED = 'true';
  const res = await proxy(request('http://record.localhost:3000/cpd?year=2026'));
  assert.equal(new URL(rewriteOf(res)!).pathname, '/record/cpd');
  assert.equal(new URL(rewriteOf(res)!).search, '?year=2026');
});

test('on: canonical redirect from npcollab.com/record/* is temporary (307)', async () => {
  process.env.SUBDOMAINS_ENABLED = 'true';
  const res = await proxy(request('https://npcollab.com/record/cpd?year=2026'));
  assert.equal(res.status, 307);
  assert.equal(location(res), 'https://record.npcollab.com/cpd?year=2026');
});

test('on: forged X-Forwarded-Host is ignored', async () => {
  process.env.SUBDOMAINS_ENABLED = 'true';
  const res = await proxy(request('http://localhost:3000/', { 'x-forwarded-host': 'record.localhost:3000' }));
  assert.equal(rewriteOf(res), null);
  assert.equal(location(res), null);

  // And it can't turn the main host's admin check off
  const admin = await proxy(request('http://localhost:3000/admin', { 'x-forwarded-host': 'record.localhost:3000' }));
  assert.equal(location(admin), 'http://localhost:3000/login?redirect=%2Fadmin');
});

test('on: a crafted Host cannot reach admin pages from a space host', async () => {
  process.env.SUBDOMAINS_ENABLED = 'true';
  const member = await token('user');
  // /admin on a space host is sent to the main host, where the admin check runs
  const res = await proxy(request('https://record.npcollab.com/admin', { cookie: `npcollab_session=${member}` }));
  assert.equal(location(res), 'https://npcollab.com/admin');
  const main = await proxy(request('https://npcollab.com/admin', { cookie: `npcollab_session=${member}`, 'x-forwarded-host': 'record.npcollab.com' }));
  assert.equal(location(main), 'https://npcollab.com/dashboard');
});

test('on: a lookalike Host is not treated as a space host', async () => {
  process.env.SUBDOMAINS_ENABLED = 'true';
  for (const host of ['record.npcollab.com.evil.com', 'evilnpcollab.com', 'record.evil.localhost.example']) {
    const res = await proxy(new NextRequest('https://npcollab.com/cpd', { headers: { host } }));
    assert.equal(rewriteOf(res), null, host);
    assert.equal(location(res), null, host);
  }
});

test('on: protected main-host pages still need a session', async () => {
  process.env.SUBDOMAINS_ENABLED = 'true';
  const res = await proxy(request('https://npcollab.com/dashboard'));
  assert.equal(location(res), 'https://npcollab.com/login?redirect=%2Fdashboard');
  // From a space host, /dashboard is sent to the main host first
  const fromSpace = await proxy(request('https://record.npcollab.com/dashboard'));
  assert.equal(location(fromSpace), 'https://npcollab.com/dashboard');
});

test('on: a forged session token is rejected and both cookie forms are cleared', async () => {
  process.env.SUBDOMAINS_ENABLED = 'true';
  const res = await proxy(request('https://npcollab.com/admin', { cookie: 'npcollab_session=not-a-jwt' }));
  assert.equal(location(res), 'https://npcollab.com/login');
  const cookies = setCookies(res);
  assert.ok(cookies.some(c => c.startsWith('npcollab_session=;') && !c.includes('Domain=')));
  assert.ok(cookies.some(c => c.startsWith('npcollab_session=;') && c.includes('Domain=.npcollab.com')));
});

// ── Switch on: cookie upgrade ────────────────────────────────────────────────

test('on: an old host-only session on npcollab.com is moved to the domain-wide cookie once', async () => {
  process.env.SUBDOMAINS_ENABLED = 'true';
  const t = await token('user', 3600);
  const res = await proxy(request('https://npcollab.com/', { cookie: `npcollab_session=${t}` }));
  const cookies = setCookies(res);
  assert.equal(cookies.length, 3);
  assert.match(cookies[0], /^npcollab_session=; .*Max-Age=0/);
  assert.ok(cookies[1].startsWith(`npcollab_session=${t}; Path=/; Max-Age=`));
  assert.match(cookies[1], /Domain=\.npcollab\.com; HttpOnly; (Secure; )?SameSite=Lax$/);
  const maxAge = Number(/Max-Age=(\d+)/.exec(cookies[1])![1]);
  assert.ok(maxAge > 3500 && maxAge <= 3600, `remaining lifetime kept (${maxAge})`);
  assert.match(cookies[2], /^npcollab_sd=1; /);

  // With the marker present, nothing more happens
  const again = await proxy(request('https://npcollab.com/', { cookie: `npcollab_session=${t}; npcollab_sd=1` }));
  assert.deepEqual(setCookies(again), []);
});

test('on: no upgrade on localhost, previews or space hosts, or for a bad token', async () => {
  process.env.SUBDOMAINS_ENABLED = 'true';
  const t = await token('user');
  for (const url of ['http://localhost:3000/', 'https://npcollab-git-dev.vercel.app/', 'https://record.npcollab.com/']) {
    const res = await proxy(request(url, { cookie: `npcollab_session=${t}` }));
    assert.deepEqual(setCookies(res), [], url);
  }
  const bad = await proxy(request('https://npcollab.com/', { cookie: 'npcollab_session=forged' }));
  assert.deepEqual(setCookies(bad), []);
});

// ── CSP ──────────────────────────────────────────────────────────────────────

test('CSP: none with nothing set (as before Stage 3)', async () => {
  const res = await proxy(request('http://localhost:3000/'));
  assert.equal(res.headers.get('content-security-policy'), null);
  assert.equal(res.headers.get('content-security-policy-report-only'), null);
});

test('CSP: report-only with the switch on, a fresh nonce per request; enforce and off on request', async () => {
  process.env.SUBDOMAINS_ENABLED = 'true';
  const a = await proxy(request('http://localhost:3000/'));
  const b = await proxy(request('http://localhost:3000/'));
  const ca = a.headers.get('content-security-policy-report-only')!;
  const cb = b.headers.get('content-security-policy-report-only')!;
  assert.match(ca, /'nonce-[A-Za-z0-9+/=]+'/);
  assert.notEqual(ca, cb);
  assert.equal(a.headers.get('content-security-policy'), null);

  process.env.CSP_MODE = 'enforce';
  const e = await proxy(request('http://localhost:3000/'));
  assert.ok(e.headers.get('content-security-policy'));

  process.env.CSP_MODE = 'off';
  const o = await proxy(request('http://localhost:3000/'));
  assert.equal(o.headers.get('content-security-policy'), null);
  assert.equal(o.headers.get('content-security-policy-report-only'), null);
});

// ── Local development ────────────────────────────────────────────────────────

test('on, local dev: space host → localhost uses a refresh page (Next.js would make a localhost Location relative)', async () => {
  process.env.SUBDOMAINS_ENABLED = 'true';
  const res = await proxy(request('http://record.localhost:3000/modules/cardiac'));
  assert.equal(res.status, 200);
  assert.match(await res.text(), /http-equiv="refresh" content="0;url=http:\/\/localhost:3000\/modules\/cardiac"/);
  // Production hosts always get a real redirect
  const prod = await proxy(request('https://record.npcollab.com/modules/cardiac'));
  assert.equal(prod.status, 307);
});

test('off, local dev: record.localhost gets ordinary redirects, as before', async () => {
  const res = await proxy(request('http://record.localhost:3000/admin'));
  assert.equal(res.status, 307);
});
