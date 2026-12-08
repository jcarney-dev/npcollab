'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { spaceForPath, visibleSpaces, type SpaceSlug } from '@/lib/spaces';

// Phone only (below 768px, see globals.css): the spaces plus a Menu button
// that opens the sidebar drawer.

const ICONS: Record<SpaceSlug, React.ReactNode> = {
  learn: (
    <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.5C10 5 7 4.5 4 5v13c3-.5 6 0 8 1.5m0-13c2-1.5 5-2 8-1.5v13c-3-.5-6 0-8 1.5m0-13v13" />
  ),
  record: (
    <path strokeLinecap="round" strokeLinejoin="round" d="M9 4h6m-6 0a1 1 0 0 0-1 1v1h8V5a1 1 0 0 0-1-1M9 4H7a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-2M9 12l2 2 4-4" />
  ),
  connect: (
    <path strokeLinecap="round" strokeLinejoin="round" d="M16 19v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1m18 0v-1a4 4 0 0 0-3-3.87M15 4.13a4 4 0 0 1 0 7.75M13.5 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z" />
  ),
  events: (
    <path strokeLinecap="round" strokeLinejoin="round" d="M8 3v3m8-3v3M4 9h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z" />
  ),
};

export default function BottomTabBar({ showPreviewSpaces, menuOpen, onMenu }: { showPreviewSpaces: boolean; menuOpen: boolean; onMenu: () => void }) {
  const pathname = usePathname();
  const current = spaceForPath(pathname);

  return (
    <nav className="tab-bar" aria-label="Spaces">
      {visibleSpaces(showPreviewSpaces).map(s => (
        <Link
          key={s.slug}
          href={s.href}
          className={`tab-bar-item tab-bar-item--${s.slug}${current === s.slug ? ' is-active' : ''}`}
          aria-current={current === s.slug ? 'page' : undefined}
        >
          <svg width="22" height="22" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24" aria-hidden="true">
            {ICONS[s.slug]}
          </svg>
          <span>{s.label}</span>
        </Link>
      ))}
      <button
        className={`tab-bar-item${menuOpen ? ' is-active' : ''}`}
        onClick={onMenu}
        aria-controls="sidebar"
        aria-expanded={menuOpen}
      >
        <svg width="22" height="22" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
        </svg>
        <span>Menu</span>
      </button>
    </nav>
  );
}
