import { db } from '@/lib/db';
import { sponsors } from '@/lib/schema';
import { NextRequest } from 'next/server';
import { Resend } from 'resend';
import { sponsorEnquiryEmail } from '@/lib/submission-emails';

const VALID_OPTIONS = ['sidebar', 'module', 'homepage'];

const OPTION_LABELS: Record<string, string> = {
  sidebar:  'Sidebar Sponsor Card — $300/month',
  module:   'Module Sponsor — $500/month',
  homepage: 'Homepage Featured Sponsor Card — $600/month',
};

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { companyName, contactName, email, option, message } = body;

    // Validate
    if (!companyName || typeof companyName !== 'string' || companyName.trim().length < 2) {
      return Response.json({ error: 'Please enter your company name.' }, { status: 400 });
    }
    if (!contactName || typeof contactName !== 'string' || contactName.trim().length < 2) {
      return Response.json({ error: 'Please enter a contact name.' }, { status: 400 });
    }
    if (!email || typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return Response.json({ error: 'Please enter a valid email address.' }, { status: 400 });
    }
    if (!option || !VALID_OPTIONS.includes(option)) {
      return Response.json({ error: 'Please select a valid advertising option.' }, { status: 400 });
    }
    if (!message || typeof message !== 'string' || message.trim().length < 5) {
      return Response.json({ error: 'Please add a brief message.' }, { status: 400 });
    }

    // Save to database as inactive sponsor enquiry
    await db.insert(sponsors).values({
      companyName:  companyName.trim(),
      contactName:  contactName.trim(),
      contactEmail: email.trim().toLowerCase(),
      placement:    option,
      message:      message.trim(),
      active:       false,
    });

    // Notify admin via Resend — fire and forget
    sendAdvertEnquiryNotification({
      companyName:  companyName.trim(),
      contactName:  contactName.trim(),
      email:        email.trim().toLowerCase(),
      option,
      message:      message.trim(),
    }).catch(err => console.error('[email] Failed to send advert notification:', err));

    return Response.json({ ok: true });
  } catch (err) {
    console.error('[advertise]', err);
    return Response.json({ error: 'Server error. Please try again later.' }, { status: 500 });
  }
}

async function sendAdvertEnquiryNotification(data: {
  companyName: string;
  contactName: string;
  email: string;
  option: string;
  message: string;
}) {
  const adminEmail = process.env.ADMIN_EMAIL;
  if (!adminEmail) {
    console.warn('[email] ADMIN_EMAIL not set — skipping advert notification');
    return;
  }

  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.warn('[email] RESEND_API_KEY not set — skipping advert notification');
    return;
  }

  const resend = new Resend(apiKey);
  const FROM = process.env.RESEND_FROM_EMAIL || 'noreply@contact.npcollab.com.au';
  const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://npcollab.com';

  const email = sponsorEnquiryEmail({
    companyName: data.companyName,
    contactName: data.contactName,
    email:       data.email,
    optionLabel: OPTION_LABELS[data.option] || data.option,
    message:     data.message,
    siteUrl:     SITE_URL,
  });
  await resend.emails.send({
    from: FROM,
    to: adminEmail,
    subject: email.subject,
    html: email.html,
  });
}
