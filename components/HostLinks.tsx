'use client';

import { createContext, useContext, useMemo, type ComponentProps } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { RELATIVE_LINKS, hrefFor, internalPathname, type HostLinks } from '@/lib/hosts';

// Host-aware links for client components. The server works out the HostLinks
// (from the Host header and SUBDOMAINS_ENABLED) and AppShell provides them.
// Outside the provider every link stays relative, as before.

const HostLinksContext = createContext<HostLinks>(RELATIVE_LINKS);

export function HostLinksProvider({ links, children }: { links: HostLinks; children: React.ReactNode }) {
  return <HostLinksContext.Provider value={links}>{children}</HostLinksContext.Provider>;
}

export function useHostLinks() {
  const links = useContext(HostLinksContext);
  return useMemo(() => ({
    links,
    /** Internal path ("/record/cpd") → the href to use on this host. */
    href: (internalHref: string) => hrefFor(links, internalHref),
    /** Browser pathname ("/cpd" on record.…) → internal path ("/record/cpd"). */
    internal: (pathname: string) => internalPathname(links, pathname),
  }), [links]);
}

/** usePathname() as an internal path, whichever host the page is on. */
export function useInternalPathname(): string {
  const pathname = usePathname();
  const { internal } = useHostLinks();
  return internal(pathname);
}

/** next/link that takes an internal path and links to the right host. */
export function SpaceLink({ href, ...rest }: Omit<ComponentProps<typeof Link>, 'href'> & { href: string }) {
  const { href: resolve } = useHostLinks();
  return <Link href={resolve(href)} {...rest} />;
}

/**
 * Logs out. On a space subdomain this posts a form to the main host, which
 * clears both the host-only and the domain-wide cookie and goes to /login.
 * Otherwise it works as before.
 */
export async function logOut(links: HostLinks): Promise<void> {
  if (links.enabled && links.origins && links.site !== 'main') {
    const form = document.createElement('form');
    form.method = 'POST';
    form.action = `${links.origins.main}/api/auth/logout`;
    document.body.appendChild(form);
    form.submit();
    return;
  }
  await fetch('/api/auth/logout', { method: 'POST' });
  window.location.href = '/login';
}
