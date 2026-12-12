// Shared check for web addresses that people submit (course registration,
// job application, news link, sponsor website and logo). Pure and free of
// server imports, so client components can use safeHref() at render time.

export const MAX_URL_LENGTH = 2000;

export type UrlCheck =
  | { ok: true; url: string }
  | { ok: false; error: string };

// Whitespace and control characters anywhere in the address. The URL parser
// silently drops tabs and newlines (so "java\tscript:" parses as javascript:),
// and would otherwise accept an address whose stored text differs from what
// was checked.
// eslint-disable-next-line no-control-regex
const UNSAFE_CHARS = /[\s\u0000-\u001f\u007f-\u009f\u2028\u2029]/;

/**
 * Checks a submitted web address. Accepts only absolute http: or https:
 * addresses of at most MAX_URL_LENGTH characters with no username or password.
 * Leading and trailing spaces are trimmed; the trimmed text is what is
 * returned for storing. `label` names the field in the error message.
 */
export function checkWebUrl(input: unknown, label = 'Web address'): UrlCheck {
  if (typeof input !== 'string') {
    return { ok: false, error: `${label} is required.` };
  }
  if (input.length > MAX_URL_LENGTH) {
    return { ok: false, error: `${label} must be ${MAX_URL_LENGTH} characters or fewer.` };
  }
  const value = input.trim();
  if (!value) {
    return { ok: false, error: `${label} is required.` };
  }
  const invalid = {
    ok: false as const,
    error: `${label} must be a full web address starting with http:// or https://.`,
  };
  if (UNSAFE_CHARS.test(value)) return invalid;
  // The parser also "repairs" http:host, http:/host and https:\\host into
  // http://host; insist on the literal prefix so the stored text is plain.
  if (!/^https?:\/\//i.test(value)) return invalid;

  let parsed: URL;
  try {
    parsed = new URL(value); // no base: relative and "//host" addresses throw
  } catch {
    return invalid;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return invalid;
  if (!parsed.hostname) return invalid;
  if (parsed.username || parsed.password) {
    return { ok: false, error: `${label} must not include a username or password.` };
  }
  return { ok: true, url: value };
}

/**
 * For optional fields: blank (or missing) gives null, anything else must pass
 * checkWebUrl.
 */
export function checkOptionalWebUrl(input: unknown, label = 'Web address'):
  | { ok: true; url: string | null }
  | { ok: false; error: string } {
  if (input === undefined || input === null) return { ok: true, url: null };
  if (typeof input === 'string' && input.trim() === '') return { ok: true, url: null };
  return checkWebUrl(input, label);
}

/** True when a stored value is safe to use as a link or image address. */
export function isSafeWebUrl(value: unknown): value is string {
  return checkWebUrl(value).ok;
}

/**
 * Render-time guard for stored addresses: returns the address when it passes
 * checkWebUrl, otherwise undefined, so an old bad value (javascript:, data:,
 * etc.) is never rendered as a clickable link or an image source.
 */
export function safeHref(value: string | null | undefined): string | undefined {
  const result = checkWebUrl(value);
  return result.ok ? result.url : undefined;
}
