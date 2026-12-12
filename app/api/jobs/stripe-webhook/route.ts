import { db } from '@/lib/db';
import { jobListings } from '@/lib/schema';
import { eq } from 'drizzle-orm';
import Stripe from 'stripe';
import { NextRequest } from 'next/server';
import { Resend } from 'resend';
import { jobPaidAdminEmail } from '@/lib/submission-emails';

export const runtime = 'nodejs';

const FROM = process.env.RESEND_FROM_EMAIL || 'noreply@contact.npcollab.com.au';

export async function POST(req: NextRequest) {
  const stripeKey = process.env.STRIPE_SECRET_KEY;
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

  if (!stripeKey || !webhookSecret) {
    return Response.json({ error: 'Stripe not configured.' }, { status: 500 });
  }

  const stripe = new Stripe(stripeKey);
  const body = await req.text();
  const sig = req.headers.get('stripe-signature');

  if (!sig) {
    return Response.json({ error: 'Missing signature.' }, { status: 400 });
  }

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(body, sig, webhookSecret);
  } catch (err) {
    console.error('Webhook signature verification failed:', err);
    return Response.json({ error: 'Invalid signature.' }, { status: 400 });
  }

  if (event.type === 'checkout.session.completed') {
    const session = event.data.object as Stripe.Checkout.Session;
    const listingId = session.metadata?.listingId;

    if (!listingId) {
      console.error('No listingId in session metadata');
      return Response.json({ received: true });
    }

    // Update listing status to 'pending_approval' and record posted_at
    const [listing] = await db
      .update(jobListings)
      .set({ status: 'pending_approval', paymentStatus: 'paid', postedAt: new Date() })
      .where(eq(jobListings.id, listingId))
      .returning();

    if (!listing) {
      console.error('Listing not found:', listingId);
      return Response.json({ received: true });
    }

    // Email admin
    const resendKey = process.env.RESEND_API_KEY;
    const adminEmail = process.env.ADMIN_EMAIL;
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://npcollab.com.au';

    if (resendKey && adminEmail) {
      try {
        const resend = new Resend(resendKey);
        const email = jobPaidAdminEmail(listing, siteUrl);
        await resend.emails.send({
          from: FROM,
          to: adminEmail,
          subject: email.subject,
          html: email.html,
        });
      } catch (err) {
        console.error('Failed to send admin notification:', err);
      }
    }
  }

  return Response.json({ received: true });
}
