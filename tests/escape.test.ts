// Unit tests for the shared email escaping helpers (lib/escape.ts) and the
// submission email builders that use them (lib/submission-emails.ts). The
// builders only return strings: nothing here sends an email.
// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { escapeHtml, headerSafe, isSingleEmailAddress } from '../lib/escape';
import {
  courseSubmissionEmail,
  jobApprovedEmail,
  jobClosedEmail,
  jobPaidAdminEmail,
  newsSubmissionEmail,
  sponsorEnquiryEmail,
} from '../lib/submission-emails';

const SCRIPT = '<script>alert("x")</script>';
const ESCAPED_SCRIPT = '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;';

// ── escapeHtml ───────────────────────────────────────────────────────────────

test('escapeHtml escapes <script>', () => {
  assert.equal(escapeHtml(SCRIPT), ESCAPED_SCRIPT);
});

test('escapeHtml escapes double and single quotes', () => {
  assert.equal(escapeHtml(`" onmouseover="alert(1)`), '&quot; onmouseover=&quot;alert(1)');
  assert.equal(escapeHtml(`O'Brien`), 'O&#39;Brien');
});

test('escapeHtml escapes ampersands first, so existing entities are not double-decoded', () => {
  assert.equal(escapeHtml('Tom & Jerry'), 'Tom &amp; Jerry');
  assert.equal(escapeHtml('&lt;b&gt;'), '&amp;lt;b&amp;gt;');
  assert.equal(escapeHtml('a&b<c>d"e\'f'), 'a&amp;b&lt;c&gt;d&quot;e&#39;f');
});

test('escapeHtml leaves ordinary text alone and tolerates null and non-strings', () => {
  assert.equal(escapeHtml('Emergency NP course – Sydney 2027'), 'Emergency NP course – Sydney 2027');
  assert.equal(escapeHtml(null), '');
  assert.equal(escapeHtml(undefined), '');
  assert.equal(escapeHtml(42), '42');
});

// ── headerSafe ───────────────────────────────────────────────────────────────

test('headerSafe strips CR and LF from a subject', () => {
  const injected = 'Hello\r\nBcc: victim@example.com\r\n\r\nbody';
  const safe = headerSafe(injected);
  assert.doesNotMatch(safe, /[\r\n]/);
  assert.equal(safe, 'Hello Bcc: victim@example.com body');
  assert.equal(headerSafe('a\rb'), 'a b');
  assert.equal(headerSafe('a\nb'), 'a b');
  const LS = String.fromCharCode(0x2028), PS = String.fromCharCode(0x2029), NEL = String.fromCharCode(0x85);
  assert.equal(headerSafe(`a${LS}b${PS}c${NEL}d`), 'a b c d');
});

test('headerSafe does not HTML-escape and tolerates null', () => {
  assert.equal(headerSafe('Q&A <live>'), 'Q&A <live>');
  assert.equal(headerSafe(null), '');
  assert.equal(headerSafe(undefined), '');
});

// ── isSingleEmailAddress ─────────────────────────────────────────────────────

test('isSingleEmailAddress accepts one plain address only', () => {
  assert.equal(isSingleEmailAddress('mentor@health.nsw.gov.au'), true);
  assert.equal(isSingleEmailAddress('first.last+np@example.com'), true);
  assert.equal(isSingleEmailAddress("o'brien@health.nsw.gov.au"), true);
  assert.equal(isSingleEmailAddress('a@example.com\r\nBcc: b@example.com'), false);
  assert.equal(isSingleEmailAddress('a@example.com, b@example.com'), false);
  assert.equal(isSingleEmailAddress('a@example.com,b@example.com'), false);
  assert.equal(isSingleEmailAddress('Name <a@example.com>'), false);
  assert.equal(isSingleEmailAddress('<script>@example.com'), false);
  assert.equal(isSingleEmailAddress('no-at-sign'), false);
  assert.equal(isSingleEmailAddress(''), false);
  assert.equal(isSingleEmailAddress(null), false);
});

// ── Submission emails: rendered to strings, never sent ───────────────────────

const SITE = 'https://npcollab.example';

test('course submission email escapes a <script> title in the body and subject stays plain', () => {
  const { subject, html } = courseSubmissionEmail({
    courseName: `Course ${SCRIPT}`,
    providerName: 'Provider & Co',
    courseType: 'workshop',
    dateLabel: '1/2/2027',
    location: '<b>Sydney</b>',
    cost: '$100 "early"',
    cpdHours: '6',
    registrationUrl: 'https://example.com/reg?a=1&b="2"',
    submitterName: `<img src=x onerror=alert(1)>`,
    submitterEmail: 'x@example.com',
    siteUrl: SITE,
  });
  assert.ok(!html.includes('<script>'), 'raw <script> must not appear');
  assert.ok(!html.includes('<img src=x'), 'raw <img> must not appear');
  assert.ok(!html.includes('<b>Sydney'), 'raw <b> must not appear');
  assert.ok(html.includes(`Course ${ESCAPED_SCRIPT}`));
  assert.ok(html.includes('Provider &amp; Co'));
  assert.ok(html.includes('href="https://example.com/reg?a=1&amp;b=&quot;2&quot;"'));
  assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;'));
  // Subjects are plain text (no HTML escaping) with no line breaks.
  assert.equal(subject, `[NPCollab] New course submission: Course ${SCRIPT}`);
});

test('course submission subject cannot carry a header line break', () => {
  const { subject } = courseSubmissionEmail({
    courseName: 'Evil\r\nBcc: victim@example.com',
    providerName: 'p', courseType: 'other', dateLabel: 'd', location: 'l',
    registrationUrl: 'https://example.com', siteUrl: SITE,
  });
  assert.doesNotMatch(subject, /[\r\n]/);
});

test('news submission email escapes title, summary, url, source and submitter', () => {
  const { subject, html } = newsSubmissionEmail({
    title: `News ${SCRIPT}`,
    summary: `Summary ${SCRIPT}`,
    type: 'external',
    url: 'https://example.com/?q="x"&y=<z>',
    sourceName: `<i>Source</i>`,
    submitterName: `"Name"`,
    submitterEmail: `<e@example.com>`,
    siteUrl: SITE,
  });
  assert.ok(!html.includes('<script>'));
  assert.ok(!html.includes('<i>Source'));
  assert.ok(html.includes(`News ${ESCAPED_SCRIPT}`));
  assert.ok(html.includes(`Summary ${ESCAPED_SCRIPT}`));
  assert.ok(html.includes('href="https://example.com/?q=&quot;x&quot;&amp;y=&lt;z&gt;"'));
  assert.ok(html.includes('&quot;Name&quot; (&lt;e@example.com&gt;)'));
  assert.doesNotMatch(subject, /[\r\n]/);
});

test('job emails escape the job title and employer', () => {
  const listing = {
    jobTitle: `NP ${SCRIPT}`,
    employerName: 'A & B "Health"',
    location: '<u>Perth</u>',
    contactEmail: 'jobs@example.com',
  };
  for (const { html } of [
    jobPaidAdminEmail(listing, SITE),
    jobApprovedEmail(listing, new Date('2027-01-31T00:00:00Z'), SITE),
    jobClosedEmail(listing),
  ]) {
    assert.ok(!html.includes('<script>'));
    assert.ok(html.includes(`NP ${ESCAPED_SCRIPT}`));
    assert.ok(html.includes('A &amp; B &quot;Health&quot;'));
  }
  const paid = jobPaidAdminEmail({ ...listing, jobTitle: 'X\r\nBcc: v@example.com' }, SITE);
  assert.doesNotMatch(paid.subject, /[\r\n]/);
  assert.ok(!jobPaidAdminEmail(listing, SITE).html.includes('<u>Perth'));
});

test('sponsor enquiry email escapes every field', () => {
  const { subject, html } = sponsorEnquiryEmail({
    companyName: `Co ${SCRIPT}`,
    contactName: `'Contact'`,
    email: 'a@example.com',
    optionLabel: 'Sidebar Sponsor Card — $300/month',
    message: 'Hi <b>there</b> & welcome',
    siteUrl: SITE,
  });
  assert.ok(!html.includes('<script>'));
  assert.ok(!html.includes('<b>there'));
  assert.ok(html.includes(`Co ${ESCAPED_SCRIPT}`));
  assert.ok(html.includes('&#39;Contact&#39;'));
  assert.ok(html.includes('Hi &lt;b&gt;there&lt;/b&gt; &amp; welcome'));
  assert.doesNotMatch(subject, /[\r\n]/);
});

// ── Login email: the escaped link still decodes to the exact URL ─────────────

test('login email escapes the link without changing it', async () => {
  // lib/login-links imports lib/db, which only needs a connection string to
  // exist; nothing here connects to a database.
  process.env.DATABASE_URL ??= 'postgresql://unused:unused@localhost:5432/unused';
  const { loginEmailHtml } = await import('../lib/login-links');
  const url = 'https://npcollab.example/auth/verify?token=abc123&redirect=%2Fmodules%2Fknee';
  const html = loginEmailHtml(`Jo <script>`, url, '123456');
  const escapedUrl = 'https://npcollab.example/auth/verify?token=abc123&amp;redirect=%2Fmodules%2Fknee';
  assert.equal(html.split(`href="${escapedUrl}"`).length - 1, 2, 'both links carry the escaped URL');
  assert.ok(html.includes(`>${escapedUrl}</a>`));
  assert.ok(!html.includes('<script>'));
  assert.ok(html.includes('Hi Jo &lt;script&gt;,'));
  // An HTML parser turns &amp; back into &, so the link a member clicks is unchanged.
  assert.equal(escapedUrl.replace(/&amp;/g, '&'), url);
});
