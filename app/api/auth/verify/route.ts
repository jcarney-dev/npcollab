import { NextRequest, NextResponse } from 'next/server';
import { logError } from '@/lib/logger';
import { completeLogin, consumeLinkToken, requestHostLinks, safeRedirect } from '@/lib/login-links';

/**
 * POST /api/auth/verify — body: { token, remember?, redirect? }
 *
 * Only called when the person clicks "Continue to NPCollab" on /auth/verify,
 * so link scanners that open (GET) the page never use up the token.
 * The token is consumed atomically: UPDATE … WHERE used = false AND not expired RETURNING.
 *
 * Errors: 'invalid' | 'used' | 'expired' (shown as specific messages on the verify page).
 */
export async function POST(req: NextRequest) {
  let body: { token?: unknown; remember?: unknown; redirect?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ success: false, error: 'invalid' }, { status: 400 });
  }

  const token = typeof body.token === 'string' ? body.token.trim() : '';
  if (!token) {
    return NextResponse.json({ success: false, error: 'invalid' }, { status: 400 });
  }

  const remember = body.remember !== false; // on by default
  const redirect = safeRedirect(body.redirect, requestHostLinks(req));

  try {
    const result = await consumeLinkToken(token);
    if ('error' in result) {
      return NextResponse.json({ success: false, error: result.error }, { status: result.error === 'invalid' ? 400 : 410 });
    }

    const res = await completeLogin(result.email, remember, redirect, req);
    if (!res) {
      await logError('[auth/verify]', `Valid link used but ${result.email} is not approved and active; no session created`);
      return NextResponse.json({ success: false, error: 'invalid' }, { status: 403 });
    }
    return res;
  } catch (err) {
    await logError('[auth/verify]', err);
    return NextResponse.json({ success: false, error: 'server_error' }, { status: 500 });
  }
}
