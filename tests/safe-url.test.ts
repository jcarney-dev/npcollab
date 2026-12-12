// Unit tests for the shared web address check (lib/safe-url.ts).
// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_URL_LENGTH,
  checkOptionalWebUrl,
  checkWebUrl,
  isSafeWebUrl,
  safeHref,
} from '../lib/safe-url';

function rejected(input: unknown) {
  const r = checkWebUrl(input, 'Registration URL');
  assert.equal(r.ok, false, `expected ${JSON.stringify(input)} to be rejected`);
  return r.ok ? '' : r.error;
}

test('valid http and https addresses are accepted and returned trimmed', () => {
  assert.deepEqual(checkWebUrl('https://example.com'), { ok: true, url: 'https://example.com' });
  assert.deepEqual(checkWebUrl('http://example.com/path?q=1&r=2#x'), { ok: true, url: 'http://example.com/path?q=1&r=2#x' });
  assert.deepEqual(checkWebUrl('https://www.ahpra.gov.au/Registration.aspx'), { ok: true, url: 'https://www.ahpra.gov.au/Registration.aspx' });
  assert.deepEqual(checkWebUrl('HTTPS://EXAMPLE.COM/A'), { ok: true, url: 'HTTPS://EXAMPLE.COM/A' });
  assert.deepEqual(checkWebUrl('https://example.com:8443/x'), { ok: true, url: 'https://example.com:8443/x' });
});

test('javascript: is rejected, whatever its case', () => {
  rejected('javascript:alert(1)');
  rejected('JavaScript:alert(1)');
  rejected('JAVASCRIPT:alert(document.cookie)');
  rejected('jAvAsCrIpT://example.com/%0Aalert(1)');
});

test('data: and vbscript: are rejected, whatever their case', () => {
  rejected('data:text/html,<script>alert(1)</script>');
  rejected('DATA:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==');
  rejected('vbscript:msgbox(1)');
  rejected('VBScript:msgbox(1)');
});

test('other schemes are rejected', () => {
  rejected('ftp://example.com/file');
  rejected('file:///etc/passwd');
  rejected('mailto:someone@example.com');
  rejected('blob:https://example.com/uuid');
});

test('leading and trailing whitespace is trimmed, never used to hide a scheme', () => {
  assert.deepEqual(checkWebUrl('  https://example.com  '), { ok: true, url: 'https://example.com' });
  assert.deepEqual(checkWebUrl('\thttps://example.com\n'), { ok: true, url: 'https://example.com' });
  rejected('  javascript:alert(1)');
  rejected('\n\tjavascript:alert(1)');
  rejected('\u0000javascript:alert(1)');
});

test('whitespace or control characters inside the address are rejected', () => {
  rejected('java\tscript:alert(1)');
  rejected('java\nscript:alert(1)');
  rejected('https://exa\nmple.com');
  rejected('https://example.com/a b');
  rejected(`https://example.com/a${String.fromCharCode(0x2028)}b`);
});

test('scheme-relative and relative addresses are rejected', () => {
  rejected('//evil.example.com');
  rejected('//evil.example.com/path');
  rejected('/relative/path');
  rejected('example.com');
  rejected('www.example.com/course');
});

test('addresses with embedded credentials are rejected with their own message', () => {
  assert.match(rejected('https://user:pass@example.com'), /username or password/);
  assert.match(rejected('https://user@example.com'), /username or password/);
  assert.match(rejected('http://:secret@example.com'), /username or password/);
  // A credentials-looking path is fine: the host is example.com.
  assert.equal(checkWebUrl('https://example.com/user@domain').ok, true);
});

test('very long input is rejected', () => {
  const base = 'https://example.com/';
  const atLimit = base + 'a'.repeat(MAX_URL_LENGTH - base.length);
  assert.equal(atLimit.length, MAX_URL_LENGTH);
  assert.equal(checkWebUrl(atLimit).ok, true);
  assert.match(rejected(atLimit + 'a'), /2000 characters or fewer/);
  assert.match(rejected('https://example.com/' + 'a'.repeat(100_000)), /2000 characters or fewer/);
});

test('missing, blank and non-string values are rejected', () => {
  assert.match(rejected(undefined), /required/);
  assert.match(rejected(null), /required/);
  assert.match(rejected(''), /required/);
  assert.match(rejected('   '), /required/);
  rejected(42);
  rejected({ href: 'https://example.com' });
  rejected(['https://example.com']);
});

test('malformed http addresses are rejected', () => {
  rejected('http://');
  rejected('https://');
  rejected('http:example');
  rejected('http:/example.com');
  rejected('https:\\\\evil.example.com');
  rejected('https:/\\evil.example.com');
  rejected('https://exa mple.com');
});

test('error messages name the field', () => {
  assert.equal(
    rejected('javascript:alert(1)'),
    'Registration URL must be a full web address starting with http:// or https://.',
  );
});

test('checkOptionalWebUrl: blank gives null, anything else must pass', () => {
  assert.deepEqual(checkOptionalWebUrl(undefined), { ok: true, url: null });
  assert.deepEqual(checkOptionalWebUrl(null), { ok: true, url: null });
  assert.deepEqual(checkOptionalWebUrl(''), { ok: true, url: null });
  assert.deepEqual(checkOptionalWebUrl('  '), { ok: true, url: null });
  assert.deepEqual(checkOptionalWebUrl(' https://example.com '), { ok: true, url: 'https://example.com' });
  assert.equal(checkOptionalWebUrl('javascript:alert(1)').ok, false);
  assert.equal(checkOptionalWebUrl('//evil.example.com').ok, false);
});

test('safeHref / isSafeWebUrl: render guard for stored values', () => {
  assert.equal(safeHref('https://example.com/a'), 'https://example.com/a');
  assert.equal(safeHref('javascript:alert(1)'), undefined);
  assert.equal(safeHref('JaVaScRiPt:alert(1)'), undefined);
  assert.equal(safeHref(' javascript:alert(1)'), undefined);
  assert.equal(safeHref('data:text/html,hi'), undefined);
  assert.equal(safeHref('vbscript:msgbox(1)'), undefined);
  assert.equal(safeHref('//evil.example.com'), undefined);
  assert.equal(safeHref(''), undefined);
  assert.equal(safeHref(null), undefined);
  assert.equal(safeHref(undefined), undefined);
  assert.equal(isSafeWebUrl('https://example.com'), true);
  assert.equal(isSafeWebUrl('javascript:alert(1)'), false);
});
