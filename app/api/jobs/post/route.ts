import { randomUUID } from 'node:crypto';
import { db } from '@/lib/db';
import { jobListings } from '@/lib/schema';
import Stripe from 'stripe';
import { NextRequest } from 'next/server';
import { checkWebUrl } from '@/lib/safe-url';
import { isSingleEmailAddress } from '@/lib/escape';
import { logError } from '@/lib/logger';
import { startJobCheckout, type JobListingInput } from '@/lib/job-checkout';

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

export async function POST(req: NextRequest) {
  const body = await req.json();
  const { employerName, contactEmail, jobTitle, location, employmentType, specialty, description, salaryRange, applicationUrl, turnstileToken } = body;

  if (!employerName?.trim() || !contactEmail?.trim() || !jobTitle?.trim() || !location?.trim() || !description?.trim() || !applicationUrl?.trim()) {
    return Response.json({ error: 'Required fields missing.' }, { status: 400 });
  }

  // Validate email: one plain address, as it becomes the To header of the
  // approval and closing emails.
  if (!isSingleEmailAddress(contactEmail.trim())) {
    return Response.json({ error: 'Invalid email address.' }, { status: 400 });
  }

  const appUrl = checkWebUrl(applicationUrl, 'Application URL');
  if (!appUrl.ok) return Response.json({ error: appUrl.error }, { status: 400 });

  // Before the CAPTCHA and before anything is written
  const stripeKey = process.env.STRIPE_SECRET_KEY;
  if (!stripeKey) {
    return Response.json({ error: 'Stripe is not configured.' }, { status: 500 });
  }

  // Turnstile verification
  if (!turnstileToken) {
    return Response.json({ error: 'CAPTCHA verification required.' }, { status: 400 });
  }
  const turnstileOk = await verifyTurnstile(turnstileToken);
  if (!turnstileOk) {
    return Response.json({ error: 'CAPTCHA verification failed. Please try again.' }, { status: 400 });
  }

  const listing: JobListingInput = {
    employerName: employerName.trim(),
    contactEmail: contactEmail.trim(),
    jobTitle: jobTitle.trim(),
    location: location.trim(),
    employmentType: employmentType || 'full-time',
    specialty: specialty?.trim() || '',
    description: description.trim(),
    salaryRange: salaryRange?.trim() || null,
    applicationUrl: appUrl.url,
  };

  const stripe = new Stripe(stripeKey);
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://npcollab.com.au';

  // Checkout session first, then one insert with the session id, then the URL:
  // see lib/job-checkout.ts for why this order can't leave an orphan row.
  const result = await startJobCheckout(listing, {
    newId: randomUUID,
    createCheckoutSession: async (listingId, l) => {
      const session = await stripe.checkout.sessions.create({
        mode: 'payment',
        payment_method_types: ['card'],
        line_items: [
          {
            price_data: {
              currency: 'aud',
              product_data: {
                name: `NPCollab Job Listing — ${l.jobTitle}`,
                description: `30-day job listing at ${l.employerName}`,
              },
              unit_amount: 9900, // $99.00 AUD in cents
            },
            quantity: 1,
          },
        ],
        metadata: {
          listingId,
        },
        customer_email: l.contactEmail,
        success_url: `${siteUrl}/community/jobs/success?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${siteUrl}/community/jobs/post?cancelled=1`,
      });
      return { id: session.id, url: session.url };
    },
    insertListing: async row => {
      await db.insert(jobListings).values(row);
    },
    expireCheckoutSession: async sessionId => {
      await stripe.checkout.sessions.expire(sessionId);
    },
  });

  if (!result.ok) {
    await logError(`[jobs/post] ${result.stage}`, result.cause);
    return Response.json({ error: result.error }, { status: result.status });
  }

  return Response.json({ url: result.url });
}
