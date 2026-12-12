import type { ReactNode } from 'react';
import type { Sponsor } from '@/lib/schema';
import { safeHref } from '@/lib/safe-url';

/**
 * Links to the sponsor's website only when it is a safe http(s) address;
 * otherwise the same content is shown without a link. The logo is used only
 * when its address is safe too.
 */
function SponsorLink({ sponsor, className, children }: { sponsor: Sponsor; className: string; children: ReactNode }) {
  const href = safeHref(sponsor.websiteUrl);
  if (!href) return <span className={className}>{children}</span>;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer sponsored" className={className}>
      {children}
    </a>
  );
}

interface SidebarSponsorProps {
  sponsor: Sponsor;
}

/** Tasteful sponsor card shown at the bottom of the sidebar. */
export function SidebarSponsorCard({ sponsor }: SidebarSponsorProps) {
  return (
    <div className="sidebar-sponsor">
      <span className="sidebar-sponsor-label">Sponsored</span>
      <SponsorLink sponsor={sponsor} className="sidebar-sponsor-link">
        {safeHref(sponsor.logoUrl) ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={safeHref(sponsor.logoUrl)}
            alt={sponsor.companyName}
            className="sidebar-sponsor-logo"
          />
        ) : (
          <span className="sidebar-sponsor-name">{sponsor.companyName}</span>
        )}
      </SponsorLink>
    </div>
  );
}

interface HomepageSponsorProps {
  sponsor: Sponsor;
}

/** Larger sponsor card shown on the homepage. */
export function HomepageSponsorCard({ sponsor }: HomepageSponsorProps) {
  return (
    <div className="homepage-sponsor">
      <span className="homepage-sponsor-label">Sponsored</span>
      <SponsorLink sponsor={sponsor} className="homepage-sponsor-link">
        {safeHref(sponsor.logoUrl) ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={safeHref(sponsor.logoUrl)}
            alt={sponsor.companyName}
            className="homepage-sponsor-logo"
          />
        ) : (
          <span className="homepage-sponsor-name">{sponsor.companyName}</span>
        )}
        <span className="homepage-sponsor-text">
          Proudly supporting NPCollab
        </span>
      </SponsorLink>
    </div>
  );
}

interface ModuleSponsorProps {
  sponsor: Sponsor;
}

/** Small "supported by" attribution at the bottom of a module overview. */
export function ModuleSponsorCard({ sponsor }: ModuleSponsorProps) {
  return (
    <div className="module-sponsor">
      <span className="module-sponsor-label">Supported by</span>
      <SponsorLink sponsor={sponsor} className="module-sponsor-link">
        {safeHref(sponsor.logoUrl) ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={safeHref(sponsor.logoUrl)}
            alt={sponsor.companyName}
            className="module-sponsor-logo"
          />
        ) : (
          <span className="module-sponsor-name">{sponsor.companyName}</span>
        )}
      </SponsorLink>
    </div>
  );
}
