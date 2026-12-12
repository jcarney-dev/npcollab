// Shared escaping for anything a visitor submits that ends up in an email.
// Pure, so it can be unit tested and used anywhere.

const HTML_ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/**
 * Escapes text for an HTML body or a quoted attribute value. null and
 * undefined become ''; other non-strings are converted with String().
 */
export function escapeHtml(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value).replace(/[&<>"']/g, c => HTML_ESCAPES[c]);
}

/**
 * Makes text safe for an email header (subject, display name and the like):
 * every run of CR, LF and other line breaks becomes a single space, so a
 * submitted value can never start a new header line. Plain text, no HTML
 * escaping.
 */
export function headerSafe(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value).replace(/[\r\n\u0085\u2028\u2029]+/g, ' ').trim();
}

// One plain address: no spaces, commas, semicolons, angle brackets, double
// quotes, brackets or line breaks, so it can't carry a display name or a
// second recipient into a header. Apostrophes are allowed (o'brien@...).
const SINGLE_EMAIL = /^[^\s@,;<>"()]+@[^\s@,;<>"()]+\.[^\s@,;<>"()]+$/;

/** True when the value is one plain email address that is safe for to/replyTo. */
export function isSingleEmailAddress(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 254 && SINGLE_EMAIL.test(value);
}
