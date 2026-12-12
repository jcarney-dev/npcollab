import { NextRequest, NextResponse } from 'next/server';
import { logError } from '@/lib/logger';
import {
  RATE_LIMITS,
  completeLogin,
  consumeLoginCode,
  getClientIp,
  normaliseEmail,
  recordAndCount,
  requestHostLinks,
  safeRedirect,
} from '@/lib/login-links';

// One message for every wrong, expired, used-up or unknown code, so the
// response never reveals whether an address has an account.
const CODE_FAILED = {
  success: false,
  error: 'invalid_code',
  message: "That code didn't work. Codes expire after 15 minutes or 5 wrong tries. Check the code in your most recent email, or send a new one.",
};

/**
 * POST /api/auth/verify-code — body: { email, code, remember?, redirect? }
 * Logs in with the six-digit code from the login email.
 */
export async function POST(req: NextRequest) {
  let body: { email?: unknown; code?: unknown; remember?: unknown; redirect?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(CODE_FAILED, { status: 400 });
  }

  const email = normaliseEmail(body.email);
  const code = typeof body.code === 'string' ? body.code.replace(/\s+/g, '') : '';
  if (!email || !/^\d{6}$/.test(code)) {
    return NextResponse.json(
      { success: false, error: 'invalid_format', message: 'Enter your email address and the six-digit code from the email.' },
      { status: 400 },
    );
  }

  const remember = body.remember !== false; // on by default
  const redirect = safeRedirect(body.redirect, requestHostLinks(req));
  const ip = getClientIp(req);

  try {
    const { ipCount } = await recordAndCount('code_attempt', email, ip);
    if (ipCount > RATE_LIMITS.codeAttemptsPerIp) {
      await logError('[auth/verify-code]', `Code attempt blocked for ${email} (IP ${ip}): ${ipCount} attempts from this IP in 15 minutes`);
      return NextResponse.json(
        { success: false, error: 'rate_limited', message: 'Too many attempts from this network. Please wait 15 minutes and try again, or use the link in the email.' },
        { status: 429 },
      );
    }

    const consumed = await consumeLoginCode(email, code);
    if (!consumed) {
      return NextResponse.json(CODE_FAILED, { status: 401 });
    }

    const res = await completeLogin(consumed.email, remember, redirect, req);
    if (!res) {
      await logError('[auth/verify-code]', `Valid code used but ${consumed.email} is not approved and active; no session created`);
      return NextResponse.json(CODE_FAILED, { status: 401 });
    }
    return res;
  } catch (err) {
    await logError('[auth/verify-code]', err);
    return NextResponse.json(
      { success: false, error: 'server_error', message: 'Something went wrong. Please try again.' },
      { status: 500 },
    );
  }
}
