import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { courses } from '@/lib/schema';
import { verifySessionToken, SESSION_COOKIE_NAME } from '@/lib/session';
import { Resend } from 'resend';
import { checkWebUrl } from '@/lib/safe-url';
import { courseSubmissionEmail } from '@/lib/submission-emails';

async function verifyTurnstile(token: string): Promise<boolean> {
  try {
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ secret: process.env.TURNSTILE_SECRET_KEY, response: token }),
    });
    const data = await res.json() as { success: boolean };
    return data.success === true;
  } catch {
    return false;
  }
}

const resend = new Resend(process.env.RESEND_API_KEY);

export async function POST(req: NextRequest) {
  // Must be logged in
  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return NextResponse.json({ error: 'Unauthorised' }, { status: 401 });
  const session = await verifySessionToken(token);
  if (!session) return NextResponse.json({ error: 'Unauthorised' }, { status: 401 });

  let body: Record<string, string>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
  }

  const {
    courseName, providerName, providerEmail, courseType, specialty,
    description, dateStart, dateEnd, location, cost, cpdHours,
    registrationUrl, submitterName, submitterEmail, turnstileToken,
  } = body;

  if (!courseName?.trim() || !providerName?.trim() || !description?.trim() ||
      !dateStart || !location?.trim() || !registrationUrl?.trim()) {
    return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
  }

  const regUrl = checkWebUrl(registrationUrl, 'Registration URL');
  if (!regUrl.ok) return NextResponse.json({ error: regUrl.error }, { status: 400 });

  // Turnstile verification
  if (!turnstileToken) {
    return NextResponse.json({ error: 'CAPTCHA verification required.' }, { status: 400 });
  }
  const turnstileOk = await verifyTurnstile(turnstileToken);
  if (!turnstileOk) {
    return NextResponse.json({ error: 'CAPTCHA verification failed. Please try again.' }, { status: 400 });
  }

  try {
    await db.insert(courses).values({
      courseName: courseName.trim(),
      providerName: providerName.trim(),
      providerEmail: providerEmail?.trim() || null,
      courseType: courseType?.trim() || 'other',
      specialty: specialty?.trim() || '',
      description: description.trim(),
      dateStart: new Date(dateStart),
      dateEnd: dateEnd ? new Date(dateEnd) : null,
      location: location.trim(),
      cost: cost?.trim() || null,
      cpdHours: cpdHours?.trim() || null,
      registrationUrl: regUrl.url,
      source: submitterName?.trim() ? `${submitterName.trim()}${submitterEmail?.trim() ? ` <${submitterEmail.trim()}>` : ''}` : null,
      status: 'draft',
      paymentStatus: 'manual',
    });

    // Email admin
    const adminEmail = process.env.ADMIN_EMAIL;
    if (adminEmail && process.env.RESEND_API_KEY) {
      const dateLabel = dateEnd
        ? `${new Date(dateStart).toLocaleDateString('en-AU')} – ${new Date(dateEnd).toLocaleDateString('en-AU')}`
        : new Date(dateStart).toLocaleDateString('en-AU');

      const email = courseSubmissionEmail({
        courseName: courseName.trim(),
        providerName: providerName.trim(),
        courseType: courseType || 'other',
        dateLabel,
        location: location.trim(),
        cost,
        cpdHours,
        registrationUrl: regUrl.url,
        submitterName,
        submitterEmail,
        siteUrl: process.env.NEXT_PUBLIC_SITE_URL || 'https://npcollab.com',
      });
      await resend.emails.send({
        from: process.env.RESEND_FROM_EMAIL || 'noreply@contact.npcollab.com.au',
        to: adminEmail,
        subject: email.subject,
        html: email.html,
      });
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('[courses/submit]', err);
    return NextResponse.json({ error: 'Database error' }, { status: 500 });
  }
}
