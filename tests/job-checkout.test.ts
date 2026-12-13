// Job listing payment start (lib/job-checkout.ts and POST /api/jobs/post):
// a Stripe failure must never leave a pending listing behind. Stripe and the
// database are fakes; nothing here touches the network or a database.
// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CHECKOUT_FAILED_MESSAGE,
  SAVE_FAILED_MESSAGE,
  startJobCheckout,
  type JobCheckoutDeps,
  type JobListingInput,
  type JobListingRow,
} from '../lib/job-checkout';

const LISTING: JobListingInput = {
  employerName: 'Example Health',
  contactEmail: 'hr@example.invalid',
  jobTitle: 'Nurse Practitioner',
  location: 'Newcastle NSW',
  employmentType: 'full-time',
  specialty: 'Emergency',
  description: 'A test listing.',
  salaryRange: null,
  applicationUrl: 'https://example.invalid/apply',
};

const ID = '11111111-2222-4333-8444-555555555555';

/** Fake Stripe and database that record every call, in order. */
function fakes(opts: { checkout?: 'ok' | 'throw' | 'no-url'; insert?: 'ok' | 'throw'; expire?: 'ok' | 'throw' } = {}) {
  const calls: string[] = [];
  const rows: JobListingRow[] = [];
  const sessions: { id: string; listingId: string; expired: boolean }[] = [];
  const deps: JobCheckoutDeps = {
    newId: () => ID,
    createCheckoutSession: async (listingId) => {
      calls.push('checkout');
      if (opts.checkout === 'throw') throw new Error('Stripe is down');
      const s = { id: 'cs_test_fake_1', listingId, expired: false };
      sessions.push(s);
      return { id: s.id, url: opts.checkout === 'no-url' ? null : 'https://checkout.stripe.test/c/pay/cs_test_fake_1' };
    },
    insertListing: async (row) => {
      calls.push('insert');
      if (opts.insert === 'throw') throw new Error('database unavailable');
      rows.push(row);
    },
    expireCheckoutSession: async (id) => {
      calls.push('expire');
      if (opts.expire === 'throw') throw new Error('Stripe is down');
      const s = sessions.find(x => x.id === id);
      if (s) s.expired = true;
    },
  };
  return { deps, calls, rows, sessions };
}

test('Stripe failure: no listing is written and no URL is returned', async () => {
  const f = fakes({ checkout: 'throw' });
  const result = await startJobCheckout(LISTING, f.deps);
  assert.equal(result.ok, false);
  assert.deepEqual(f.calls, ['checkout']);
  assert.equal(f.rows.length, 0);
  if (!result.ok) {
    assert.equal(result.stage, 'checkout');
    assert.equal(result.status, 502);
    assert.equal(result.error, CHECKOUT_FAILED_MESSAGE);
    assert.match(String(result.cause), /Stripe is down/);
  }
  assert.ok(!('url' in result));
});

test('Stripe returns a session without a URL: no listing is written', async () => {
  const f = fakes({ checkout: 'no-url' });
  const result = await startJobCheckout(LISTING, f.deps);
  assert.equal(result.ok, false);
  assert.deepEqual(f.calls, ['checkout']);
  assert.equal(f.rows.length, 0);
});

test('success: session first, then one insert carrying both ids, then the URL', async () => {
  const f = fakes();
  const result = await startJobCheckout(LISTING, f.deps);
  assert.deepEqual(f.calls, ['checkout', 'insert']);
  assert.equal(f.rows.length, 1);
  const row = f.rows[0];
  // The webhook finds the listing by the id in the session metadata
  assert.equal(f.sessions[0].listingId, ID);
  assert.equal(row.id, ID);
  assert.equal(row.stripeSessionId, 'cs_test_fake_1');
  assert.equal(row.status, 'pending');
  assert.equal(row.paymentStatus, 'unpaid');
  assert.equal(row.jobTitle, LISTING.jobTitle);
  assert.deepEqual(result, { ok: true, listingId: ID, url: 'https://checkout.stripe.test/c/pay/cs_test_fake_1' });
});

test('insert failure: no URL is handed out and the session is expired', async () => {
  const f = fakes({ insert: 'throw' });
  const result = await startJobCheckout(LISTING, f.deps);
  assert.equal(result.ok, false);
  assert.deepEqual(f.calls, ['checkout', 'insert', 'expire']);
  assert.equal(f.rows.length, 0);
  assert.equal(f.sessions[0].expired, true);
  if (!result.ok) {
    assert.equal(result.stage, 'save');
    assert.equal(result.status, 500);
    assert.equal(result.error, SAVE_FAILED_MESSAGE);
  }
});

test('insert failure: a failed expire is ignored', async () => {
  const f = fakes({ insert: 'throw', expire: 'throw' });
  const result = await startJobCheckout(LISTING, f.deps);
  assert.equal(result.ok, false);
  assert.equal(f.rows.length, 0);
});

test('process stops after the session is created: nothing is written', async () => {
  // Simulate the process dying between the two steps: the insert never runs.
  const f = fakes();
  const neverInserts: JobCheckoutDeps = { ...f.deps, insertListing: () => new Promise<void>(() => {}) };
  const pending = startJobCheckout(LISTING, neverInserts);
  await new Promise(r => setTimeout(r, 20));
  assert.equal(f.rows.length, 0); // no orphan row
  assert.equal(f.sessions.length, 1); // an unpaid session nobody has the URL for
  void pending;
});

// ── Route: Stripe not configured ─────────────────────────────────────────────

test('POST /api/jobs/post without a Stripe key: 500, no CAPTCHA call, no database write', async () => {
  // lib/db needs a DATABASE_URL at import. This one is never reachable, and
  // every outgoing fetch (Turnstile, the Neon HTTP driver) is recorded and refused.
  process.env.DATABASE_URL = 'postgresql://test:test@127.0.0.1:9/not-a-database';
  delete process.env.STRIPE_SECRET_KEY;
  const fetched: string[] = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    fetched.push(String(input instanceof Request ? input.url : input));
    throw new Error('network is not allowed in tests');
  }) as typeof fetch;
  try {
    const { POST } = await import('../app/api/jobs/post/route');
    const { NextRequest } = await import('next/server');
    const req = new NextRequest('http://localhost/api/jobs/post', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ...LISTING, turnstileToken: 'XXXX.DUMMY.TOKEN.XXXX' }),
    });
    const res = await POST(req);
    assert.equal(res.status, 500);
    assert.deepEqual(await res.json(), { error: 'Stripe is not configured.' });
    assert.deepEqual(fetched, []);
  } finally {
    globalThis.fetch = realFetch;
  }
});
