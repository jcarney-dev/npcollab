import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { Resend } from 'resend';
import { and, eq, gt, isNull, isNotNull, lt, or, sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { magicLinks, usersV2, authRateEvents } from '@/lib/schema';
import { createSessionToken, sessionCookieOptions, sessionMaxAge } from '@/lib/session';
import {
  RELATIVE_LINKS,
  allowedAbsoluteRedirect,
  canonicalSiteUrl,
  hostLinksFor,
  sessionCookieDomain,
  subdomainsEnabled,
  type HostLinks,
} from '@/lib/hosts';
import { isSecureCookieEnv, loginCookieLines } from '@/lib/session-cookies';

// ── Settings ─────────────────────────────────────────────────────────────────

export const LOGIN_LINK_TTL_MS = 15 * 60 * 1000; // link and code expire together
export const MAX_CODE_ATTEMPTS = 5;

const RATE_WINDOW_MS = 15 * 60 * 1000;
export const RATE_LIMITS = {
  requestsPerEmail: 5,   // login emails per address per 15 minutes
  requestsPerIp: 30,     // per IP per 15 minutes (shared hospital networks)
  codeAttemptsPerIp: 30, // code guesses per IP per 15 minutes
};

const DEFAULT_REDIRECT = '/dashboard';

// ── Hashing ──────────────────────────────────────────────────────────────────

function getSecret(): string {
  const secret = process.env.ACCESS_COOKIE_SECRET;
  if (!secret) throw new Error('ACCESS_COOKIE_SECRET env var is not set');
  return secret;
}

/** SHA-256 hex of a link token. Matches the SQL backfill in drizzle/0015. */
export function hashToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

/**
 * HMAC of a six-digit code, keyed on the server secret and bound to its link.
 * A plain hash of a six-digit code could be reversed by trying all 10^6 values.
 */
function hashCode(tokenHash: string, code: string): string {
  return createHmac('sha256', getSecret()).update(`login-code:${tokenHash}:${code}`).digest('hex');
}

function hexEqual(a: string, b: string): boolean {
  const x = Buffer.from(a, 'hex');
  const y = Buffer.from(b, 'hex');
  return x.length === y.length && timingSafeEqual(x, y);
}

// ── Request helpers ──────────────────────────────────────────────────────────

export function getClientIp(req: NextRequest): string {
  return req.headers.get('x-forwarded-for')?.split(',')[0].trim()
    || req.headers.get('x-real-ip')
    || 'unknown';
}

/**
 * Only allow relative paths on this site: must start with a single "/".
 * Anything else ("//evil.com", "/\\evil.com", "https://…") falls back to the dashboard.
 *
 * With subdomains switched on, an absolute URL on one of our own hosts
 * (npcollab.com, record./connect./events.npcollab.com, or the *.localhost
 * equivalents in development) is also allowed, so a member who started on
 * record.npcollab.com goes back there after logging in. Its path must pass
 * the same checks. Any other host is refused.
 */
export function safeRedirect(value: unknown, links: HostLinks = RELATIVE_LINKS): string {
  if (typeof value !== 'string' || value.length === 0 || value.length > 2000) return DEFAULT_REDIRECT;
  if (/[\\\u0000-\u001f\u007f]/.test(value)) return DEFAULT_REDIRECT;
  if (!value.startsWith('/')) {
    const url = allowedAbsoluteRedirect(links, value);
    if (!url) return DEFAULT_REDIRECT;
    const path = safeRelativeRedirect(url.pathname + url.search + url.hash);
    if (path === DEFAULT_REDIRECT) return DEFAULT_REDIRECT;
    // Back on the main host: keep it relative, as before
    return url.origin === links.origins?.main ? path : url.origin + path;
  }
  return safeRelativeRedirect(value);
}

function safeRelativeRedirect(value: string): string {
  if (!value.startsWith('/') || value.startsWith('//')) return DEFAULT_REDIRECT;
  if (/[\\\u0000-\u001f\u007f]/.test(value)) return DEFAULT_REDIRECT;
  try {
    const base = 'https://npcollab.invalid';
    if (new URL(value, base).origin !== base) return DEFAULT_REDIRECT;
  } catch {
    return DEFAULT_REDIRECT;
  }
  // Don't send people back to the login screens after logging in
  if (/^\/(login|auth\/|api\/)/.test(value)) return DEFAULT_REDIRECT;
  return value;
}

/** Host links for an API request: which of our hosts a redirect may go to. */
export function requestHostLinks(req: NextRequest): HostLinks {
  return hostLinksFor(req.headers.get('host'), subdomainsEnabled());
}

export function normaliseEmail(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const email = value.trim().toLowerCase();
  if (!email || !email.includes('@') || email.length > 320) return null;
  return email;
}

/** Case- and space-insensitive match on users_v2.email, in case older rows weren't normalised. */
export function emailMatches(email: string) {
  return sql`lower(trim(${usersV2.email})) = ${email}`;
}

// ── Rate limiting (database-backed, sliding 15-minute window) ─────────────────

type RateKind = 'login_request' | 'code_attempt';

/** Records this attempt, then counts attempts in the window (including this one). */
export async function recordAndCount(
  kind: RateKind,
  email: string,
  ip: string,
): Promise<{ emailCount: number; ipCount: number }> {
  const now = new Date();
  await db.insert(authRateEvents).values({ kind, email, ip, createdAt: now });

  const since = new Date(now.getTime() - RATE_WINDOW_MS);
  const [row] = await db
    .select({
      emailCount: sql<number>`count(*) filter (where ${authRateEvents.email} = ${email})`.mapWith(Number),
      ipCount:    sql<number>`count(*) filter (where ${authRateEvents.ip} = ${ip})`.mapWith(Number),
    })
    .from(authRateEvents)
    .where(and(
      eq(authRateEvents.kind, kind),
      gt(authRateEvents.createdAt, since),
      or(eq(authRateEvents.email, email), eq(authRateEvents.ip, ip)),
    ));

  return { emailCount: row?.emailCount ?? 0, ipCount: row?.ipCount ?? 0 };
}

// ── Creating and sending links ───────────────────────────────────────────────

/**
 * Creates a link + code for this email. Only hashes are stored. The link
 * always points at the canonical login host (NEXT_PUBLIC_SITE_URL), whatever
 * host the member started on.
 */
export async function createLoginLink(email: string, redirect: string = DEFAULT_REDIRECT, links: HostLinks = RELATIVE_LINKS) {
  const token = randomBytes(32).toString('hex');
  const code = randomInt(0, 1_000_000).toString().padStart(6, '0');
  const tokenHash = hashToken(token);

  await db.insert(magicLinks).values({
    email,
    tokenHash,
    codeHash:  hashCode(tokenHash, code),
    expiresAt: new Date(Date.now() + LOGIN_LINK_TTL_MS),
    used:      false,
  });

  const params = new URLSearchParams({ token });
  const safe = safeRedirect(redirect, links);
  if (safe !== DEFAULT_REDIRECT) params.set('redirect', safe);

  return { code, loginUrl: `${canonicalSiteUrl()}/auth/verify?${params.toString()}` };
}

/** "123456" → "123 456" for easier reading in the email. */
export function formatCode(code: string): string {
  return `${code.slice(0, 3)} ${code.slice(3)}`;
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}

export function loginEmailText(name: string, loginUrl: string, code: string): string {
  return [
    `Hi ${name},`,
    '',
    'Use this link to log in to NPCollab:',
    loginUrl,
    '',
    `Or enter this code on the login page: ${formatCode(code)}`,
    '',
    'The link and code expire in 15 minutes and can only be used once.',
    '',
    "If you didn't request this, you can safely ignore this email.",
  ].join('\n');
}

export function loginEmailHtml(name: string, loginUrl: string, code: string): string {
  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
</head>
<body style="margin:0;padding:0;background:#f7f8fa;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f7f8fa;padding:40px 20px;">
    <tr>
      <td align="center">
        <table width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:12px;overflow:hidden;box-shadow:0 4px 20px rgba(0,0,0,0.08);">

          <!-- Header -->
          <tr>
            <td style="background:#0B1829;padding:28px 40px;text-align:center;">
              <span style="color:#fff;font-size:20px;font-weight:700;letter-spacing:-0.02em;">NPCollab</span>
              <div style="color:#C9A84C;font-size:12px;margin-top:4px;font-weight:500;">Australian Nurse Practitioners</div>
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td style="padding:40px;">
              <h2 style="margin:0 0 12px;font-size:22px;font-weight:700;color:#0B1829;font-family:Georgia,serif;">
                Your login link
              </h2>
              <p style="margin:0 0 8px;font-size:15px;color:#4A6080;line-height:1.6;">
                Hi ${escapeHtml(name)},
              </p>
              <p style="margin:0 0 28px;font-size:15px;color:#4A6080;line-height:1.6;">
                Click the button below to log in to NPCollab. This link expires in <strong>15 minutes</strong> and can only be used once.
              </p>

              <!-- CTA Button -->
              <table cellpadding="0" cellspacing="0" width="100%">
                <tr>
                  <td align="center">
                    <a href="${loginUrl}"
                       style="display:inline-block;background:#0B1829;color:#ffffff;text-decoration:none;padding:14px 36px;border-radius:8px;font-size:15px;font-weight:700;letter-spacing:0.01em;">
                      Log in to NPCollab
                    </a>
                  </td>
                </tr>
              </table>

              <!-- Code -->
              <p style="margin:28px 0 8px;font-size:15px;color:#4A6080;line-height:1.6;text-align:center;">
                Or enter this code on the login page:
              </p>
              <p style="margin:0 0 8px;font-size:32px;font-weight:700;color:#0B1829;letter-spacing:0.15em;text-align:center;font-family:'SFMono-Regular',Menlo,Consolas,monospace;">
                ${formatCode(code)}
              </p>
              <p style="margin:0;font-size:13px;color:#4A6080;line-height:1.6;text-align:center;">
                Handy if the link opens in a different browser or on a different device.
              </p>

              <p style="margin:28px 0 0;font-size:13px;color:#4A6080;line-height:1.6;text-align:center;">
                If you didn&apos;t request this, you can safely ignore this email.<br>
                Someone may have entered your email address by mistake.
              </p>

              <hr style="margin:28px 0;border:none;border-top:1px solid #DDE3EC;">

              <p style="margin:0;font-size:12px;color:#94a3b8;line-height:1.5;">
                If the button doesn&apos;t work, copy and paste this link into your browser:<br>
                <a href="${loginUrl}" style="color:#C9A84C;word-break:break-all;">${loginUrl}</a>
              </p>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background:#f7f8fa;padding:20px 40px;text-align:center;border-top:1px solid #DDE3EC;">
              <p style="margin:0;font-size:12px;color:#94a3b8;">
                © ${new Date().getFullYear()} NPCollab · Educational purposes only
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `.trim();
}

/**
 * Sends a login email. Throws if Resend reports an error, so failures reach
 * the error log (Resend returns errors rather than throwing them).
 */
export async function sendLoginEmail(to: string, subject: string, html: string, text: string): Promise<void> {
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    if (process.env.NODE_ENV !== 'production') {
      console.log(`[login-links] RESEND_API_KEY not set. Login email for ${to}:\n${text}`);
      return;
    }
    throw new Error('RESEND_API_KEY is not set; login email not sent');
  }
  const { error } = await new Resend(key).emails.send({
    from: process.env.RESEND_FROM_EMAIL || 'noreply@contact.npcollab.com.au',
    to,
    subject,
    html,
    text,
  });
  if (error) throw new Error(`Resend failed to send login email to ${to}: ${error.name}: ${error.message}`);
}

// ── Consuming links and codes ────────────────────────────────────────────────

export type LinkFailure = 'invalid' | 'used' | 'expired';

/**
 * Atomically marks the link used, but only if it is unused and unexpired.
 * Rows created before migration 0015 (token_hash null) are matched on the plain token.
 */
export async function consumeLinkToken(token: string): Promise<{ email: string } | { error: LinkFailure }> {
  const tokenHash = hashToken(token);
  const matchToken = or(
    eq(magicLinks.tokenHash, tokenHash),
    and(isNull(magicLinks.tokenHash), eq(magicLinks.token, token)),
  );
  const now = new Date();

  const [consumed] = await db
    .update(magicLinks)
    .set({ used: true })
    .where(and(matchToken, eq(magicLinks.used, false), gt(magicLinks.expiresAt, now)))
    .returning({ email: magicLinks.email });

  if (consumed) return { email: consumed.email };

  // Work out why, for a specific message
  const [row] = await db
    .select({ used: magicLinks.used, expiresAt: magicLinks.expiresAt })
    .from(magicLinks)
    .where(matchToken)
    .limit(1);

  if (!row) return { error: 'invalid' };
  if (row.used) return { error: 'used' };
  return { error: 'expired' };
}

/** Email the link was sent to, in any state. Used for "send me a new link". */
export async function emailForToken(token: string): Promise<string | null> {
  const tokenHash = hashToken(token);
  const [row] = await db
    .select({ email: magicLinks.email })
    .from(magicLinks)
    .where(or(
      eq(magicLinks.tokenHash, tokenHash),
      and(isNull(magicLinks.tokenHash), eq(magicLinks.token, token)),
    ))
    .limit(1);
  return row?.email ?? null;
}

/**
 * Checks a six-digit code against this email's live codes and consumes the
 * matching link. Each live code's attempt counter goes up first (atomically),
 * so every code allows at most MAX_CODE_ATTEMPTS guesses.
 */
export async function consumeLoginCode(email: string, code: string): Promise<{ email: string } | null> {
  const now = new Date();

  const candidates = await db
    .update(magicLinks)
    .set({ codeAttempts: sql`${magicLinks.codeAttempts} + 1` })
    .where(and(
      eq(magicLinks.email, email),
      eq(magicLinks.used, false),
      gt(magicLinks.expiresAt, now),
      isNotNull(magicLinks.codeHash),
      isNotNull(magicLinks.tokenHash),
      lt(magicLinks.codeAttempts, MAX_CODE_ATTEMPTS),
    ))
    .returning({ id: magicLinks.id, tokenHash: magicLinks.tokenHash, codeHash: magicLinks.codeHash });

  // Compare against every candidate so timing doesn't reveal which matched
  let matchId: string | null = null;
  for (const c of candidates) {
    if (hexEqual(hashCode(c.tokenHash!, code), c.codeHash!) && !matchId) matchId = c.id;
  }
  if (!matchId) return null;

  const [consumed] = await db
    .update(magicLinks)
    .set({ used: true })
    .where(and(eq(magicLinks.id, matchId), eq(magicLinks.used, false), gt(magicLinks.expiresAt, now)))
    .returning({ email: magicLinks.email });

  return consumed ? { email: consumed.email } : null;
}

// ── Session ──────────────────────────────────────────────────────────────────

/**
 * Starts a session for an approved, active user and returns the JSON response
 * with the cookie set. Returns null if the account can't log in.
 */
export async function completeLogin(
  email: string,
  remember: boolean,
  redirect: string,
  req: NextRequest,
): Promise<NextResponse | null> {
  const [user] = await db
    .select()
    .from(usersV2)
    .where(and(emailMatches(email), eq(usersV2.approved, true), eq(usersV2.active, true)))
    .limit(1);

  if (!user) return null;

  await db.update(usersV2).set({ lastLogin: new Date() }).where(eq(usersV2.id, user.id));

  const maxAge = sessionMaxAge(user.role, remember);
  const sessionToken = await createSessionToken({ userId: user.id, email: user.email, role: user.role }, maxAge);

  const host = req.headers.get('host');
  const res = NextResponse.json({ success: true, redirect: safeRedirect(redirect, requestHostLinks(req)) });

  // Domain=.npcollab.com only with subdomains on and on an npcollab.com host
  const domain = sessionCookieDomain(host, subdomainsEnabled());
  const lines = loginCookieLines({ host, domain, token: sessionToken, maxAge, secure: isSecureCookieEnv() });
  if (lines) {
    for (const line of lines) res.headers.append('Set-Cookie', line);
  } else {
    res.cookies.set(sessionCookieOptions(sessionToken, maxAge));
  }
  return res;
}
