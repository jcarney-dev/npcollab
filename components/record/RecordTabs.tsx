'use client';

import { SpaceLink, useInternalPathname } from '@/components/HostLinks';

// Sub-navigation for the Record space. More tabs (documents) are added here
// as those parts of Record are built.
const TABS = [
  { href: '/record',     label: 'Overview', match: (p: string) => p === '/record' },
  { href: '/record/cpd', label: 'CPD',      match: (p: string) => p === '/record/cpd' || p.startsWith('/record/cpd/') },
  { href: '/record/practice', label: 'Practice', match: (p: string) => p === '/record/practice' || p.startsWith('/record/practice/') },
  { href: '/record/cases', label: 'Case log', match: (p: string) => p === '/record/cases' || p.startsWith('/record/cases/') },
  { href: '/record/cv',    label: 'CV',       match: (p: string) => p === '/record/cv' },
];

export default function RecordTabs() {
  const pathname = useInternalPathname();
  return (
    <nav className="record-tabs" aria-label="Record">
      {TABS.map(t => {
        const active = t.match(pathname);
        return (
          <SpaceLink
            key={t.href}
            href={t.href}
            className={`record-tab${active ? ' is-active' : ''}`}
            aria-current={active ? 'page' : undefined}
          >
            {t.label}
          </SpaceLink>
        );
      })}
    </nav>
  );
}
