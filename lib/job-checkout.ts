// Starting payment for a job listing (POST /api/jobs/post).
//
// Order matters, so that no failure can leave an unpaid listing with no
// checkout session behind, not even the process dying between the steps:
//
//   1. pick the listing id here, before anything is written
//   2. create the Stripe checkout session, with that id in its metadata
//   3. insert the listing once, with its id and the session id together
//   4. only then hand the checkout URL back to the employer
//
// If step 2 fails, nothing has been written. If step 3 fails, or the process
// stops before it, the session exists at Stripe but nobody has its URL, so it
// can't be paid and simply expires; it is also expired straight away when the
// insert fails. The webhook (app/api/jobs/stripe-webhook) finds the listing by
// the id in the session metadata, and that row always exists before the
// employer can reach the payment page.
//
// The database and Stripe calls are passed in, so this can be tested with
// fakes (tests/job-checkout.test.ts): no network, no database.

export interface JobListingInput {
  employerName: string;
  contactEmail: string;
  jobTitle: string;
  location: string;
  employmentType: string;
  specialty: string;
  description: string;
  salaryRange: string | null;
  applicationUrl: string;
}

export interface JobListingRow extends JobListingInput {
  id: string;
  status: 'pending';
  paymentStatus: 'unpaid';
  stripeSessionId: string;
}

export interface CheckoutSession {
  id: string;
  url: string | null;
}

export interface JobCheckoutDeps {
  /** A new listing id (a UUID). */
  newId: () => string;
  /** Creates the Stripe checkout session for this listing. */
  createCheckoutSession: (listingId: string, listing: JobListingInput) => Promise<CheckoutSession>;
  /** Inserts the listing row. */
  insertListing: (row: JobListingRow) => Promise<void>;
  /** Best effort: expires a session whose listing couldn't be saved. */
  expireCheckoutSession?: (sessionId: string) => Promise<void>;
}

// The job form already shows these strings as its own fallbacks.
export const CHECKOUT_FAILED_MESSAGE = 'Could not initiate payment. Please try again.';
export const SAVE_FAILED_MESSAGE = 'Something went wrong. Please try again.';

export type JobCheckoutResult =
  | { ok: true; listingId: string; url: string }
  | { ok: false; stage: 'checkout' | 'save'; status: number; error: string; cause: unknown };

export async function startJobCheckout(listing: JobListingInput, deps: JobCheckoutDeps): Promise<JobCheckoutResult> {
  const listingId = deps.newId();

  let session: CheckoutSession;
  try {
    session = await deps.createCheckoutSession(listingId, listing);
  } catch (err) {
    return { ok: false, stage: 'checkout', status: 502, error: CHECKOUT_FAILED_MESSAGE, cause: err };
  }
  if (!session.url) {
    return {
      ok: false, stage: 'checkout', status: 502, error: CHECKOUT_FAILED_MESSAGE,
      cause: new Error('Stripe returned a checkout session without a URL'),
    };
  }

  try {
    await deps.insertListing({
      ...listing,
      id: listingId,
      status: 'pending',
      paymentStatus: 'unpaid',
      stripeSessionId: session.id,
    });
  } catch (err) {
    if (deps.expireCheckoutSession) {
      try {
        await deps.expireCheckoutSession(session.id);
      } catch {
        // Unpaid sessions expire on their own; the URL was never handed out.
      }
    }
    return { ok: false, stage: 'save', status: 500, error: SAVE_FAILED_MESSAGE, cause: err };
  }

  return { ok: true, listingId, url: session.url };
}
