import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { usersV2 } from '@/lib/schema';
import { logError } from '@/lib/logger';
import {
  RATE_LIMITS,
  createLoginLink,
  emailForToken,
  emailMatches,
  getClientIp,
  loginEmailHtml,
  loginEmailText,
  normaliseEmail,
  recordAndCount,
  requestHostLinks,
  safeRedirect,
  sendLoginEmail,
} from '@/lib/login-links';
import type { HostLinks } from '@/lib/hosts';

// Always return the same response, whatever happened, so addresses can't be probed.
// The real reason goes to the error log (AdminDashboard → Error Logs).
const GENERIC_RESPONSE = {
  message: "If that email address belongs to an approved NPCollab account, we've sent a login link and a six-digit code. They expire in 15 minutes.",
};

// Responses take at least this long, so a sent email can't be told apart by timing
const MIN_RESPONSE_MS = 1200;

/**
 * POST /api/auth/request-login
 * Body: { email, redirect? } from the login page, or
 *       { token, redirect? } from "Send me a new link" on the verify page.
 */
export async function POST(req: NextRequest) {
  const started = Date.now();

  let body: { email?: unknown; token?: unknown; redirect?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }

  const fromToken = typeof body.token === 'string' && body.token.trim() !== '';
  let email = normaliseEmail(body.email);
  if (!email && !fromToken) {
    return NextResponse.json({ error: 'Please enter a valid email address.' }, { status: 400 });
  }

  const links = requestHostLinks(req);
  const redirect = safeRedirect(body.redirect, links);
  const ip = getClientIp(req);

  try {
    if (!email && fromToken) {
      email = await emailForToken((body.token as string).trim());
      if (!email) {
        await logError('[request-login]', `New link not sent (IP ${ip}): "send me a new link" used with an unknown token`);
      }
    }

    if (email) {
      const reason = await sendLinkIfAllowed(email, ip, redirect, links);
      if (reason) {
        await logError('[request-login]', `Login link not sent to ${email} (IP ${ip}): ${reason}`);
      }
    }
  } catch (err) {
    await logError('[request-login]', err);
  }

  const wait = MIN_RESPONSE_MS - (Date.now() - started);
  if (wait > 0) await new Promise(resolve => setTimeout(resolve, wait));

  return NextResponse.json(GENERIC_RESPONSE);
}

/** Sends a login email if limits and account status allow. Returns the reason if not sent. */
async function sendLinkIfAllowed(email: string, ip: string, redirect: string, links: HostLinks): Promise<string | null> {
  const { emailCount, ipCount } = await recordAndCount('login_request', email, ip);

  if (ipCount > RATE_LIMITS.requestsPerIp) {
    return `rate limited: ${ipCount} requests from this IP in 15 minutes (limit ${RATE_LIMITS.requestsPerIp})`;
  }
  if (emailCount > RATE_LIMITS.requestsPerEmail) {
    return `rate limited: ${emailCount} requests for this email in 15 minutes (limit ${RATE_LIMITS.requestsPerEmail})`;
  }

  const [user] = await db
    .select({ name: usersV2.name, approved: usersV2.approved, active: usersV2.active })
    .from(usersV2)
    .where(emailMatches(email))
    .limit(1);

  if (!user) return 'no account with this email';
  if (!user.approved) return 'account not approved yet';
  if (!user.active) return 'account is disabled (active = false)';

  const { code, loginUrl } = await createLoginLink(email, redirect, links);
  await sendLoginEmail(
    email,
    'Your NPCollab login link',
    loginEmailHtml(user.name, loginUrl, code),
    loginEmailText(user.name, loginUrl, code),
  );
  return null;
}
