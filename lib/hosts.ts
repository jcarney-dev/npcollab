// Hosts and URLs for the NPCollab spaces (Stage 3: subdomains).
//
// Pure functions only: no Next.js imports, so the proxy, server components,
// client components and the tests can all use this file.
//
// When SUBDOMAINS_ENABLED is 'true' (read on the server only):
//   npcollab.com           hub, Learn, public pages, login, admin
//   learn.npcollab.com     redirects to npcollab.com (same path)
//   record.npcollab.com    serves /record/*  at clean paths (/cpd, not /record/cpd)
//   connect.npcollab.com   serves /connect/*
//   events.npcollab.com    serves /events/*
// The same mapping works locally on localhost / record.localhost:3000 etc.
// Any other host (*.vercel.app previews, 127.0.0.1, unknown domains) behaves
// as the main host: no rewrites and relative links, exactly as before.

export const PRODUCTION_DOMAIN = 'npcollab.com';
export const PRODUCTION_COOKIE_DOMAIN = '.npcollab.com';

export const SPACE_SITES = ['record', 'connect', 'events'] as const;
export type SpaceSite = (typeof SPACE_SITES)[number];
/** Where a page is served. 'main' is npcollab.com (hub, Learn, public pages, admin). */
export type Site = 'main' | SpaceSite;
type HostLabel = Site | 'learn';

const HOST_LABELS: readonly HostLabel[] = ['learn', ...SPACE_SITES];

/**
 * Top-level path segments served only by the main host. On a space host a
 * link to one of these (a sidebar link, /login, /admin) is redirected to the
 * main host instead of being rewritten into the space, where it would 404.
 * tests/hosts.test.ts checks this list against the app/ folders.
 */
export const MAIN_HOST_SEGMENTS: ReadonlySet<string> = new Set([
  // app/(main)
  'about', 'advertise', 'analytics', 'assessment', 'business', 'clinical-essentials',
  'community', 'contact', 'dashboard', 'employers', 'health-tech', 'intro', 'mentoring',
  'metaspecialties', 'modules', 'passport', 'profile', 'research', 'scope',
  'starting-role', 'streams', 'support',
  // app/(public)
  'auth', 'login', 'request-access',
  // app/admin
  'admin',
]);

// ── The switch ───────────────────────────────────────────────────────────────

/** Server-side only: SUBDOMAINS_ENABLED is not exposed to the browser. */
export function subdomainsEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.SUBDOMAINS_ENABLED?.trim().toLowerCase() === 'true';
}

// ── Reading a Host header ────────────────────────────────────────────────────

interface ParsedHost {
  hostname: string;
  port: string;
}

/** "Record.NPCollab.com:443" → { hostname: "record.npcollab.com", port: "443" }. Null if malformed. */
export function parseHost(raw: string | null | undefined): ParsedHost | null {
  if (!raw) return null;
  const m = /^([a-z0-9-]+(?:\.[a-z0-9-]+)*)\.?(?::(\d{1,5}))?$/.exec(raw.trim().toLowerCase());
  if (!m) return null;
  return { hostname: m[1], port: m[2] ?? '' };
}

export interface HostFamily {
  protocol: 'https:' | 'http:';
  /** The main host, with its port when there is one: "npcollab.com" or "localhost:3000". */
  base: string;
  production: boolean;
}

export interface HostInfo {
  /** Null for hosts that aren't ours (previews, IPs): they behave as the main host. */
  family: HostFamily | null;
  label: HostLabel;
}

const NOT_OURS: HostInfo = { family: null, label: 'main' };

/** Matches hosts exactly: never substring or "ends with" tests on the label. */
export function classifyHost(raw: string | null | undefined): HostInfo {
  const parsed = parseHost(raw);
  if (!parsed) return NOT_OURS;
  const { hostname, port } = parsed;

  let family: HostFamily;
  let root: string;
  if (hostname === PRODUCTION_DOMAIN || hostname.endsWith('.' + PRODUCTION_DOMAIN)) {
    if (port && port !== '443') return NOT_OURS;
    family = { protocol: 'https:', base: PRODUCTION_DOMAIN, production: true };
    root = PRODUCTION_DOMAIN;
  } else if (hostname === 'localhost' || hostname.endsWith('.localhost')) {
    family = { protocol: 'http:', base: port ? `localhost:${port}` : 'localhost', production: false };
    root = 'localhost';
  } else {
    return NOT_OURS;
  }

  if (hostname === root) return { family, label: 'main' };
  const sub = hostname.slice(0, -(root.length + 1));
  const label = HOST_LABELS.find(l => l === sub);
  // www.npcollab.com, a.record.npcollab.com and so on: not a space host
  return label ? { family, label } : NOT_OURS;
}

/** True for npcollab.com and any *.npcollab.com host, whatever the switch says. */
export function isProductionHost(raw: string | null | undefined): boolean {
  const parsed = parseHost(raw);
  if (!parsed) return false;
  return parsed.hostname === PRODUCTION_DOMAIN || parsed.hostname.endsWith('.' + PRODUCTION_DOMAIN);
}

/**
 * Domain attribute for the session cookie: ".npcollab.com" only when the
 * switch is on and the request is to npcollab.com or one of its subdomains.
 * Never on localhost, *.localhost, *.vercel.app or anything else.
 */
export function sessionCookieDomain(raw: string | null | undefined, enabled: boolean): string | undefined {
  return enabled && isProductionHost(raw) ? PRODUCTION_COOKIE_DOMAIN : undefined;
}

// ── Origins and links ────────────────────────────────────────────────────────

export type SiteOrigins = Record<Site | 'learn', string>;

export function siteOrigins(family: HostFamily): SiteOrigins {
  const at = (label: string) => `${family.protocol}//${label ? `${label}.` : ''}${family.base}`;
  return { main: at(''), learn: at('learn'), record: at('record'), connect: at('connect'), events: at('events') };
}

/**
 * What the browser needs to build links. Worked out on the server from the
 * Host header and the switch, then passed to client components.
 */
export interface HostLinks {
  enabled: boolean;
  /** The site this page is being served on. */
  site: Site;
  /** Null when disabled: every link stays relative. */
  origins: SiteOrigins | null;
}

export const RELATIVE_LINKS: HostLinks = { enabled: false, site: 'main', origins: null };

export function hostLinksFor(rawHost: string | null | undefined, enabled: boolean): HostLinks {
  if (!enabled) return RELATIVE_LINKS;
  const info = classifyHost(rawHost);
  if (!info.family) return RELATIVE_LINKS;
  return {
    enabled: true,
    site: info.label === 'learn' ? 'main' : info.label,
    origins: siteOrigins(info.family),
  };
}

function isSpaceSite(value: string): value is SpaceSite {
  return (SPACE_SITES as readonly string[]).includes(value);
}

function firstSegment(pathname: string): string {
  return pathname.split('/')[1] ?? '';
}

/** "/record/cpd?year=2026" → ["/record/cpd", "?year=2026"] */
function splitHref(href: string): [string, string] {
  const i = href.search(/[?#]/);
  return i === -1 ? [href, ''] : [href.slice(0, i), href.slice(i)];
}

/** Which site serves an internal (file-system) path. */
export function siteForPath(pathname: string): Site {
  const seg = firstSegment(pathname);
  return isSpaceSite(seg) ? seg : 'main';
}

/** "/record" → "/", "/record/cpd" → "/cpd". Other paths are unchanged. */
export function stripSpacePrefix(site: SpaceSite, pathname: string): string {
  if (pathname === `/${site}`) return '/';
  if (pathname.startsWith(`/${site}/`)) return pathname.slice(site.length + 1);
  return pathname;
}

/**
 * The href to use for an internal path such as "/record/cpd/new" or
 * "/modules/cardiac". Disabled: the path unchanged. Enabled: a clean
 * relative path when it is served by the current host, otherwise an
 * absolute URL on the host that serves it. External and protocol-relative
 * hrefs are returned unchanged.
 */
export function hrefFor(links: HostLinks, internalHref: string): string {
  if (!links.enabled || !links.origins) return internalHref;
  if (!internalHref.startsWith('/') || internalHref.startsWith('//')) return internalHref;
  const [pathname, rest] = splitHref(internalHref);
  const target = siteForPath(pathname);
  const shown = (target === 'main' ? pathname : stripSpacePrefix(target, pathname)) + rest;
  return target === links.site ? shown : links.origins[target] + shown;
}

/**
 * The internal path for the browser's pathname, so "/cpd" on record.… is
 * matched as "/record/cpd" by tabs, breadcrumbs and active states. Paths that
 * already carry the prefix are left alone, so this is safe whichever form
 * usePathname() returns.
 */
export function internalPathname(links: HostLinks, pathname: string): string {
  if (!links.enabled || links.site === 'main') return pathname;
  const site = links.site;
  if (pathname === `/${site}` || pathname.startsWith(`/${site}/`)) return pathname;
  return `/${site}${pathname === '/' ? '' : pathname}`;
}

// ── Proxy routing ────────────────────────────────────────────────────────────

/**
 * What the proxy does with a request before the access checks run.
 * - pass: serve the path as it is (the checks use this path)
 * - rewrite: serve this internal path; the URL in the browser stays clean
 *   (the checks use the internal path)
 * - redirect: send the browser to this absolute URL
 */
export type HostRoute =
  | { action: 'pass'; path: string }
  | { action: 'rewrite'; path: string }
  | { action: 'redirect'; url: string };

/** Paths every host serves as they are: API routes, Next.js internals, files. */
export function isSharedPath(pathname: string): boolean {
  return (
    pathname === '/api' ||
    pathname.startsWith('/api/') ||
    pathname.startsWith('/_') ||            // /_next, /_vercel, dev-only /__nextjs…
    pathname.startsWith('/.well-known/') ||
    /\/[^/]*\.[a-z0-9]{1,8}$/i.test(pathname) // robots.txt, sitemap.xml, favicon.ico, fonts…
  );
}

/**
 * Backslashes become slashes and runs of slashes collapse to one, so a path
 * like "/record//evil.com" can never become a "//evil.com" Location (which
 * a browser would treat as another site). Used for every rewrite and redirect.
 */
export function cleanPath(pathname: string): string {
  return pathname.replace(/\\/g, '/').replace(/\/{2,}/g, '/') || '/';
}

export function routeForHost(
  rawHost: string | null | undefined,
  rawPathname: string,
  search: string,
  enabled: boolean,
): HostRoute {
  if (!enabled) return { action: 'pass', path: rawPathname };
  const info = classifyHost(rawHost);
  if (!info.family) return { action: 'pass', path: rawPathname };

  const pathname = cleanPath(rawPathname);

  const origins = siteOrigins(info.family);
  const seg = firstSegment(pathname);

  // learn.npcollab.com is an alias: Learn lives on the main host
  if (info.label === 'learn') return { action: 'redirect', url: origins.main + pathname + search };

  if (info.label === 'main') {
    // Canonical redirect: npcollab.com/record/cpd → record.npcollab.com/cpd
    if (isSpaceSite(seg)) {
      return { action: 'redirect', url: origins[seg] + stripSpacePrefix(seg, pathname) + search };
    }
    return { action: 'pass', path: pathname };
  }

  const site = info.label;
  if (isSharedPath(pathname)) return { action: 'pass', path: pathname };

  // A prefixed or other-space path (old links, server action redirects)
  if (isSpaceSite(seg)) {
    return { action: 'redirect', url: origins[seg] + stripSpacePrefix(seg, pathname) + search };
  }
  // Learn, public, login and admin pages live on the main host
  if (MAIN_HOST_SEGMENTS.has(seg)) return { action: 'redirect', url: origins.main + pathname + search };

  return { action: 'rewrite', path: `/${site}${pathname === '/' ? '' : pathname}` };
}

// ── Redirect targets after login ─────────────────────────────────────────────

/**
 * Absolute URLs that may be used after login: only https/http URLs on one of
 * our own hosts in the same family as the request (npcollab.com and its
 * space subdomains, or localhost and its space subdomains), and only when
 * the switch is on. Returns the URL, or null if it isn't allowed. The path
 * part still has to pass the caller's relative-path checks.
 */
export function allowedAbsoluteRedirect(links: HostLinks, value: string): URL | null {
  if (!links.enabled || !links.origins) return null;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.username || url.password) return null;
  const allowed = [links.origins.main, links.origins.record, links.origins.connect, links.origins.events];
  return allowed.includes(url.origin) ? url : null;
}

// ── Canonical login host ─────────────────────────────────────────────────────

/** Where magic links and login pages live: NEXT_PUBLIC_SITE_URL without a trailing slash. */
export function canonicalSiteUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL || `https://${PRODUCTION_DOMAIN}`).replace(/\/+$/, '');
}
