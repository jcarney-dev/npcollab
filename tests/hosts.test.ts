// Unit tests for Stage 3 (subdomains): host mapping, links, cookies and
// redirects. Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import {
  MAIN_HOST_SEGMENTS,
  RELATIVE_LINKS,
  classifyHost,
  hostLinksFor,
  hrefFor,
  internalPathname,
  isProductionHost,
  routeForHost,
  sessionCookieDomain,
  subdomainsEnabled,
} from '../lib/hosts';
import { domainWideClearLines, loginCookieLines, upgradeSessionLines } from '../lib/session-cookies';
import { buildCsp, cspHeaderName, cspMode } from '../lib/csp';

// ── The switch ───────────────────────────────────────────────────────────────

test('SUBDOMAINS_ENABLED is off unless it is exactly "true"', () => {
  assert.equal(subdomainsEnabled({}), false);
  assert.equal(subdomainsEnabled({ SUBDOMAINS_ENABLED: 'false' }), false);
  assert.equal(subdomainsEnabled({ SUBDOMAINS_ENABLED: '1' }), false);
  assert.equal(subdomainsEnabled({ SUBDOMAINS_ENABLED: 'yes' }), false);
  assert.equal(subdomainsEnabled({ SUBDOMAINS_ENABLED: 'true' }), true);
  assert.equal(subdomainsEnabled({ SUBDOMAINS_ENABLED: ' TRUE ' }), true);
});

// ── Host classification ──────────────────────────────────────────────────────

test('our hosts are recognised exactly', () => {
  assert.equal(classifyHost('npcollab.com').label, 'main');
  assert.equal(classifyHost('npcollab.com').family?.production, true);
  assert.equal(classifyHost('record.npcollab.com').label, 'record');
  assert.equal(classifyHost('connect.npcollab.com').label, 'connect');
  assert.equal(classifyHost('events.npcollab.com').label, 'events');
  assert.equal(classifyHost('learn.npcollab.com').label, 'learn');
  assert.equal(classifyHost('RECORD.NPCollab.com').label, 'record');
  assert.equal(classifyHost('record.npcollab.com.').label, 'record');
  assert.equal(classifyHost('record.npcollab.com:443').label, 'record');
  assert.equal(classifyHost('localhost:3000').label, 'main');
  assert.equal(classifyHost('localhost:3000').family?.base, 'localhost:3000');
  assert.equal(classifyHost('record.localhost:3000').label, 'record');
  assert.equal(classifyHost('record.localhost:3000').family?.base, 'localhost:3000');
});

test('lookalike, preview and malformed hosts behave as the main host with no family', () => {
  for (const h of [
    'record.npcollab.com.evil.com',
    'evilnpcollab.com',
    'record.evilnpcollab.com',
    'npcollab.com.au',
    'www.npcollab.com',
    'a.record.npcollab.com',
    'recordx.npcollab.com',
    'npcollab.com:8080',
    'npcollab-git-dev.vercel.app',
    'record.npcollab-git-dev.vercel.app',
    '127.0.0.1:3000',
    'npcollab.com@evil.com',
    'record.npcollab.com/evil',
    '',
    null,
    undefined,
  ]) {
    const info = classifyHost(h);
    assert.equal(info.family, null, `family for ${h}`);
    assert.equal(info.label, 'main', `label for ${h}`);
  }
});

// ── Routing ──────────────────────────────────────────────────────────────────

test('switch off: every host and path passes through unchanged', () => {
  for (const h of ['npcollab.com', 'record.npcollab.com', 'learn.npcollab.com', 'record.localhost:3000', 'x.vercel.app']) {
    for (const p of ['/', '/record', '/record/cpd', '/cpd', '/modules/cardiac', '/admin', '/api/auth/verify']) {
      assert.deepEqual(routeForHost(h, p, '?a=1', false), { action: 'pass', path: p }, `${h}${p}`);
    }
  }
});

test('switch on, main host: canonical redirects for the spaces, everything else passes', () => {
  const on = (h: string, p: string, s = '') => routeForHost(h, p, s, true);
  assert.deepEqual(on('npcollab.com', '/record'), { action: 'redirect', url: 'https://record.npcollab.com/' });
  assert.deepEqual(on('npcollab.com', '/record/cpd', '?year=2026'), { action: 'redirect', url: 'https://record.npcollab.com/cpd?year=2026' });
  assert.deepEqual(on('npcollab.com', '/connect'), { action: 'redirect', url: 'https://connect.npcollab.com/' });
  assert.deepEqual(on('npcollab.com', '/events/x'), { action: 'redirect', url: 'https://events.npcollab.com/x' });
  assert.deepEqual(on('npcollab.com', '/recordings'), { action: 'pass', path: '/recordings' });
  assert.deepEqual(on('npcollab.com', '/modules/cardiac'), { action: 'pass', path: '/modules/cardiac' });
  assert.deepEqual(on('npcollab.com', '/api/record/cv/pdf'), { action: 'pass', path: '/api/record/cv/pdf' });
  assert.deepEqual(on('localhost:3000', '/record/cpd'), { action: 'redirect', url: 'http://record.localhost:3000/cpd' });
});

test('switch on, space host: clean paths rewrite into the space', () => {
  const on = (h: string, p: string, s = '') => routeForHost(h, p, s, true);
  assert.deepEqual(on('record.npcollab.com', '/'), { action: 'rewrite', path: '/record' });
  assert.deepEqual(on('record.npcollab.com', '/cpd'), { action: 'rewrite', path: '/record/cpd' });
  assert.deepEqual(on('record.npcollab.com', '/cpd/abc/edit'), { action: 'rewrite', path: '/record/cpd/abc/edit' });
  assert.deepEqual(on('connect.npcollab.com', '/'), { action: 'rewrite', path: '/connect' });
  assert.deepEqual(on('events.localhost:3000', '/'), { action: 'rewrite', path: '/events' });
});

test('switch on, space host: prefixed, other-space and main-site paths redirect', () => {
  const on = (h: string, p: string, s = '') => routeForHost(h, p, s, true);
  assert.deepEqual(on('record.npcollab.com', '/record/cpd', '?saved=1'), { action: 'redirect', url: 'https://record.npcollab.com/cpd?saved=1' });
  assert.deepEqual(on('record.npcollab.com', '/connect'), { action: 'redirect', url: 'https://connect.npcollab.com/' });
  assert.deepEqual(on('record.npcollab.com', '/modules/cardiac'), { action: 'redirect', url: 'https://npcollab.com/modules/cardiac' });
  assert.deepEqual(on('record.npcollab.com', '/admin'), { action: 'redirect', url: 'https://npcollab.com/admin' });
  assert.deepEqual(on('record.npcollab.com', '/login', '?redirect=x'), { action: 'redirect', url: 'https://npcollab.com/login?redirect=x' });
  assert.deepEqual(on('record.localhost:3000', '/auth/verify'), { action: 'redirect', url: 'http://localhost:3000/auth/verify' });
});

test('switch on, space host: API routes, Next.js internals and files are served as they are', () => {
  for (const p of ['/api/record/cpd/export/csv', '/api/auth/logout', '/_next/data/x.json', '/__nextjs_original-stack-frames', '/robots.txt', '/sitemap.xml', '/brand/npcollab-favicon.svg', '/.well-known/security.txt']) {
    assert.deepEqual(routeForHost('record.npcollab.com', p, '', true), { action: 'pass', path: p }, p);
  }
});

test('switch on: doubled slashes and backslashes can never produce a //host Location', () => {
  const on = (h: string, p: string) => routeForHost(h, p, '', true);
  assert.deepEqual(on('record.npcollab.com', '/record//evil.com/x'), { action: 'redirect', url: 'https://record.npcollab.com/evil.com/x' });
  assert.deepEqual(on('record.npcollab.com', '/record/\\evil.com/x'), { action: 'redirect', url: 'https://record.npcollab.com/evil.com/x' });
  assert.deepEqual(on('record.npcollab.com', '/record//evil'), { action: 'redirect', url: 'https://record.npcollab.com/evil' });
  assert.deepEqual(on('npcollab.com', '/record//evil.com/x'), { action: 'redirect', url: 'https://record.npcollab.com/evil.com/x' });
  assert.deepEqual(on('npcollab.com', '/connect///evil'), { action: 'redirect', url: 'https://connect.npcollab.com/evil' });
  assert.deepEqual(on('learn.npcollab.com', '//evil.com/x'), { action: 'redirect', url: 'https://npcollab.com/evil.com/x' });
  assert.deepEqual(on('record.npcollab.com', '//admin'), { action: 'redirect', url: 'https://npcollab.com/admin' });
  for (const h of ['npcollab.com', 'record.npcollab.com', 'learn.npcollab.com', 'record.localhost:3000']) {
    for (const p of ['//evil.com', '/record//evil.com/x', '/connect/\\evil/x', '///x', '/events//\\evil']) {
      const r = on(h, p);
      if (r.action === 'redirect') {
        const u = new URL(r.url);
        assert.ok(!u.pathname.startsWith('//'), `${h}${p} → ${r.url}`);
        assert.ok(u.hostname === 'npcollab.com' || u.hostname.endsWith('.npcollab.com') || u.hostname.endsWith('localhost'), `${h}${p} → ${r.url}`);
      }
    }
  }
});

test('switch on: learn. redirects to the main host, keeping the path', () => {
  assert.deepEqual(routeForHost('learn.npcollab.com', '/modules/cardiac', '?q=1', true), { action: 'redirect', url: 'https://npcollab.com/modules/cardiac?q=1' });
  assert.deepEqual(routeForHost('learn.localhost:3000', '/', '', true), { action: 'redirect', url: 'http://localhost:3000/' });
});

test('switch on: previews, unknown and spoofed hosts are never rewritten', () => {
  for (const h of ['npcollab-git-dev.vercel.app', 'record.npcollab.com.evil.com', 'www.npcollab.com', '127.0.0.1:3000']) {
    assert.deepEqual(routeForHost(h, '/record/cpd', '', true), { action: 'pass', path: '/record/cpd' }, h);
    assert.deepEqual(routeForHost(h, '/', '', true), { action: 'pass', path: '/' }, h);
  }
});

test('MAIN_HOST_SEGMENTS covers every top-level page folder and collides with no space route', () => {
  const root = join(__dirname, '..', 'app');
  const dirs = (p: string) => readdirSync(p).filter(n => statSync(join(p, n)).isDirectory());
  const topLevel = new Set<string>();
  for (const name of dirs(root)) {
    if (name === 'api') continue;
    if (name.startsWith('(')) dirs(join(root, name)).forEach(n => topLevel.add(n));
    else topLevel.add(name);
  }
  for (const space of ['record', 'connect', 'events']) topLevel.delete(space);
  for (const seg of topLevel) assert.ok(MAIN_HOST_SEGMENTS.has(seg), `app folder "${seg}" missing from MAIN_HOST_SEGMENTS`);

  for (const space of ['record', 'connect', 'events']) {
    const spaceDir = join(root, '(main)', space);
    for (const sub of dirs(spaceDir)) {
      assert.ok(!MAIN_HOST_SEGMENTS.has(sub), `/${space}/${sub} would be redirected to the main host`);
    }
  }
});

// ── Links ────────────────────────────────────────────────────────────────────

test('links stay exactly as written when the switch is off', () => {
  const off = hostLinksFor('record.npcollab.com', false);
  assert.deepEqual(off, RELATIVE_LINKS);
  for (const p of ['/', '/record', '/record/cpd?year=1', '/modules/cardiac', 'https://example.com', '#top']) {
    assert.equal(hrefFor(off, p), p);
  }
});

test('links on the main host: Learn relative, spaces absolute and clean', () => {
  const links = hostLinksFor('npcollab.com', true);
  assert.equal(hrefFor(links, '/'), '/');
  assert.equal(hrefFor(links, '/modules/cardiac'), '/modules/cardiac');
  assert.equal(hrefFor(links, '/record'), 'https://record.npcollab.com/');
  assert.equal(hrefFor(links, '/record/cpd?year=2026#x'), 'https://record.npcollab.com/cpd?year=2026#x');
  assert.equal(hrefFor(links, '/connect'), 'https://connect.npcollab.com/');
  assert.equal(hrefFor(links, 'https://example.com/record'), 'https://example.com/record');
  assert.equal(hrefFor(links, '//evil.com/record'), '//evil.com/record');
});

test('links on a space host: own space relative and clean, everything else absolute', () => {
  const links = hostLinksFor('record.localhost:3000', true);
  assert.equal(links.site, 'record');
  assert.equal(hrefFor(links, '/record'), '/');
  assert.equal(hrefFor(links, '/record/cpd/new'), '/cpd/new');
  assert.equal(hrefFor(links, '/modules/cardiac'), 'http://localhost:3000/modules/cardiac');
  assert.equal(hrefFor(links, '/'), 'http://localhost:3000/');
  assert.equal(hrefFor(links, '/events'), 'http://events.localhost:3000/');
});

test('internalPathname maps the browser path back to the file-system path', () => {
  const rec = hostLinksFor('record.npcollab.com', true);
  assert.equal(internalPathname(rec, '/'), '/record');
  assert.equal(internalPathname(rec, '/cpd'), '/record/cpd');
  assert.equal(internalPathname(rec, '/record/cpd'), '/record/cpd');
  assert.equal(internalPathname(hostLinksFor('npcollab.com', true), '/cpd'), '/cpd');
  assert.equal(internalPathname(RELATIVE_LINKS, '/cpd'), '/cpd');
});

// ── Cookies ──────────────────────────────────────────────────────────────────

test('session cookie Domain is set only for npcollab.com hosts with the switch on', () => {
  assert.equal(sessionCookieDomain('npcollab.com', true), '.npcollab.com');
  assert.equal(sessionCookieDomain('record.npcollab.com', true), '.npcollab.com');
  assert.equal(sessionCookieDomain('npcollab.com', false), undefined);
  assert.equal(sessionCookieDomain('record.npcollab.com', false), undefined);
  for (const h of ['localhost:3000', 'record.localhost:3000', 'npcollab-git-dev.vercel.app', 'record.npcollab.com.evil.com', 'evilnpcollab.com', '']) {
    assert.equal(sessionCookieDomain(h, true), undefined, h);
  }
  assert.equal(isProductionHost('www.npcollab.com'), true);
  assert.equal(isProductionHost('npcollab.com.evil.com'), false);
});

test('login cookies: domain-wide form clears the host-only cookie first', () => {
  const lines = loginCookieLines({ host: 'npcollab.com', domain: '.npcollab.com', token: 'tok', maxAge: 600, secure: true })!;
  assert.equal(lines.length, 3);
  assert.match(lines[0], /^npcollab_session=; Path=\/; Max-Age=0; Expires=[^;]+; HttpOnly; Secure; SameSite=Lax$/);
  assert.equal(lines[1], 'npcollab_session=tok; Path=/; Max-Age=600; Domain=.npcollab.com; HttpOnly; Secure; SameSite=Lax');
  assert.equal(lines[2], 'npcollab_sd=1; Path=/; Max-Age=600; Domain=.npcollab.com; HttpOnly; Secure; SameSite=Lax');
});

test('login cookies: switch off on npcollab.com clears any domain-wide cookie, then sets host-only', () => {
  const lines = loginCookieLines({ host: 'npcollab.com', domain: undefined, token: 'tok', maxAge: 600, secure: true })!;
  assert.equal(lines.length, 3);
  assert.match(lines[0], /^npcollab_session=; .*Max-Age=0; .*Domain=\.npcollab\.com/);
  assert.match(lines[1], /^npcollab_sd=; .*Max-Age=0; .*Domain=\.npcollab\.com/);
  assert.equal(lines[2], 'npcollab_session=tok; Path=/; Max-Age=600; HttpOnly; Secure; SameSite=Lax');
});

test('login cookies: localhost and previews use the existing cookie unchanged', () => {
  for (const host of ['localhost:3000', 'record.localhost:3000', 'npcollab-git-dev.vercel.app']) {
    assert.equal(loginCookieLines({ host, domain: undefined, token: 'tok', maxAge: 600, secure: false }), null, host);
  }
});

test('logout clears the domain-wide form on npcollab.com hosts only', () => {
  const prod = domainWideClearLines('record.npcollab.com', true);
  assert.equal(prod.length, 2);
  assert.ok(prod.every(l => l.includes('Domain=.npcollab.com') && l.includes('Max-Age=0')));
  assert.deepEqual(domainWideClearLines('localhost:3000', false), []);
  assert.deepEqual(domainWideClearLines('x.vercel.app', true), []);
});

test('upgrade keeps the token and moves it to the domain-wide form', () => {
  const lines = upgradeSessionLines('tok', 1234, true);
  assert.match(lines[0], /^npcollab_session=; .*Max-Age=0/);
  assert.doesNotMatch(lines[0], /Domain=/);
  assert.equal(lines[1], 'npcollab_session=tok; Path=/; Max-Age=1234; Domain=.npcollab.com; HttpOnly; Secure; SameSite=Lax');
  assert.match(lines[2], /^npcollab_sd=1; .*Domain=\.npcollab\.com/);
});

// ── Redirect after login ─────────────────────────────────────────────────────

test('safeRedirect: our hosts only, and only with the switch on', async () => {
  process.env.DATABASE_URL ??= 'postgresql://unit:test@db.invalid/none'; // never connected
  const { safeRedirect } = await import('../lib/login-links');
  const prodOn = hostLinksFor('npcollab.com', true);
  const prodOff = hostLinksFor('npcollab.com', false);
  const localOn = hostLinksFor('localhost:3000', true);

  // Relative paths: as before
  assert.equal(safeRedirect('/record/cpd'), '/record/cpd');
  assert.equal(safeRedirect('/login'), '/dashboard');
  assert.equal(safeRedirect('//evil.com'), '/dashboard');
  assert.equal(safeRedirect('/\\evil.com'), '/dashboard');

  // Our own hosts, switch on
  assert.equal(safeRedirect('https://record.npcollab.com/cpd?year=2026', prodOn), 'https://record.npcollab.com/cpd?year=2026');
  assert.equal(safeRedirect('https://events.npcollab.com/', prodOn), 'https://events.npcollab.com/');
  assert.equal(safeRedirect('https://npcollab.com/modules/cardiac', prodOn), '/modules/cardiac');
  assert.equal(safeRedirect('http://record.localhost:3000/cpd', localOn), 'http://record.localhost:3000/cpd');

  // Refused
  for (const bad of [
    'https://evil.com/',
    'https://record.npcollab.com.evil.com/',
    'https://evilnpcollab.com/',
    'https://record.npcollab.com@evil.com/',
    'https://user:pw@record.npcollab.com/',
    'http://record.npcollab.com/cpd',          // wrong scheme
    'https://record.npcollab.com:8443/cpd',    // wrong port
    'https://www.npcollab.com/',
    'https://record.npcollab.com/login',
    'https://record.npcollab.com/api/auth/verify',
    'https://record.localhost:3000/cpd',
    'javascript:alert(1)',
    'data:text/html,hi',
    'https://record.npcollab.com/\\evil.com',
  ]) {
    assert.equal(safeRedirect(bad, prodOn), '/dashboard', bad);
  }
  // Switch off: no absolute URLs at all
  assert.equal(safeRedirect('https://record.npcollab.com/cpd', prodOff), '/dashboard');
  // Production host links don't allow localhost, and the reverse
  assert.equal(safeRedirect('http://record.localhost:3000/cpd', prodOn), '/dashboard');
  assert.equal(safeRedirect('https://record.npcollab.com/cpd', localOn), '/dashboard');
});

// ── CSP ──────────────────────────────────────────────────────────────────────

test('CSP is off unless the switch is on or CSP_MODE says otherwise, and carries the nonce', () => {
  assert.equal(cspMode({}), 'off');
  assert.equal(cspMode({ SUBDOMAINS_ENABLED: 'true' }), 'report-only');
  assert.equal(cspMode({ SUBDOMAINS_ENABLED: 'true', CSP_MODE: 'off' }), 'off');
  assert.equal(cspMode({ CSP_MODE: 'report-only' }), 'report-only');
  assert.equal(cspMode({ CSP_MODE: 'enforce' }), 'enforce');
  assert.equal(cspMode({ CSP_MODE: 'off' }), 'off');
  assert.equal(cspMode({ CSP_MODE: 'nonsense' }), 'off');
  assert.equal(cspHeaderName('enforce'), 'Content-Security-Policy');
  assert.equal(cspHeaderName('report-only'), 'Content-Security-Policy-Report-Only');
  const csp = buildCsp({ nonce: 'abc', host: 'record.npcollab.com', dev: false });
  assert.match(csp, /script-src 'self' 'nonce-abc' 'strict-dynamic'/);
  assert.match(csp, /object-src 'none'/);
  assert.match(csp, /frame-ancestors 'none'/);
  assert.match(csp, /form-action 'self' https:\/\/npcollab\.com https:\/\/record\.npcollab\.com/);
  assert.doesNotMatch(csp, /unsafe-eval/);
});
