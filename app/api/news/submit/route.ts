import { db } from '@/lib/db';
import { newsItems } from '@/lib/schema';
import { NextRequest } from 'next/server';
import { verifySessionToken, SESSION_COOKIE_NAME } from '@/lib/session';
import { Resend } from 'resend';
import { checkOptionalWebUrl } from '@/lib/safe-url';
import { newsSubmissionEmail } from '@/lib/submission-emails';

const FROM = process.env.RESEND_FROM_EMAIL || 'noreply@contact.npcollab.com.au';

export async function POST(req: NextRequest) {
  // Must have a valid session
  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!token) {
    return Response.json({ error: 'You must be logged in to submit news.' }, { status: 401 });
  }
  const session = await verifySessionToken(token);
  if (!session) {
    return Response.json({ error: 'Invalid session. Please log in again.' }, { status: 401 });
  }

  const body = await req.json();
  const { title, summary, url, sourceName, submitterName, submitterEmail } = body;

  if (!title?.trim() || !summary?.trim()) {
    return Response.json({ error: 'Title and summary are required.' }, { status: 400 });
  }

  const link = checkOptionalWebUrl(url, 'URL');
  if (!link.ok) return Response.json({ error: link.error }, { status: 400 });

  // Infer type from URL presence
  const type = link.url ? 'external' : 'article';

  const [item] = await db.insert(newsItems).values({
    title:      title.trim(),
    summary:    summary.trim(),
    url:        link.url,
    type,
    sourceName: sourceName?.trim() || '',
    status:     'pending',
  }).returning();

  // Notify admin
  const resendKey = process.env.RESEND_API_KEY;
  const adminEmail = process.env.ADMIN_EMAIL;
  if (resendKey && adminEmail) {
    try {
      const resend = new Resend(resendKey);
      const email = newsSubmissionEmail({
        title:          item.title,
        summary:        item.summary,
        type,
        url:            link.url,
        sourceName:     sourceName?.trim(),
        submitterName:  submitterName?.trim(),
        submitterEmail: submitterEmail?.trim(),
        siteUrl:        process.env.NEXT_PUBLIC_SITE_URL || 'https://npcollab.com.au',
      });
      await resend.emails.send({
        from: FROM,
        to:   adminEmail,
        subject: email.subject,
        html: email.html,
      });
    } catch (err) {
      console.error('Failed to send news submission notification:', err);
    }
  }

  return Response.json({ ok: true, id: item.id });
}
