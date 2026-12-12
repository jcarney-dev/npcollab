import { headers } from 'next/headers';
import { hostLinksFor, hrefFor, subdomainsEnabled, type HostLinks } from './hosts';

/**
 * Host links for the current request (server components, server actions).
 * Worked out from the Host header and SUBDOMAINS_ENABLED; no header set by
 * the client is trusted for this.
 */
export async function requestLinks(): Promise<HostLinks> {
  const h = await headers();
  return hostLinksFor(h.get('host'), subdomainsEnabled());
}

/**
 * The href for an internal path on the current request's host: for server
 * components, GET form actions and redirect() in server actions. Unchanged
 * when subdomains are off.
 */
export async function spaceHref(internalHref: string): Promise<string> {
  return hrefFor(await requestLinks(), internalHref);
}
