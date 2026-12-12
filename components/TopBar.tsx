'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { LogoHorizontal, LogoMark } from './brand/Logo';
import { SpaceLink, logOut, useHostLinks, useInternalPathname } from './HostLinks';
import { spaceForPath, visibleSpaces } from '@/lib/spaces';
import type { UserV2 } from '@/lib/schema';

function getInitials(name: string) {
  return name.split(' ').filter(Boolean).slice(0, 2).map(w => w[0]?.toUpperCase() ?? '').join('') || 'NP';
}

interface TopBarProps {
  sessionUser: UserV2 | null;
  showPreviewSpaces: boolean;
  onMenu: () => void;
}

export default function TopBar({ sessionUser, showPreviewSpaces, onMenu }: TopBarProps) {
  const current = spaceForPath(useInternalPathname());
  const spaces = visibleSpaces(showPreviewSpaces);

  return (
    <header className="space-bar">
      <div className="space-bar-start">
        {/* Shown whenever the sidebar is off-canvas (900px and below) */}
        <button className="space-bar-menu" onClick={onMenu} aria-label="Open menu" aria-controls="sidebar">
          <svg width="22" height="22" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>
        <SpaceLink href="/" className="space-bar-logo" aria-label="NPCollab home">
          <LogoHorizontal tone="dark" height={34} className="space-bar-logo-full" />
          <LogoMark tone="dark" size={30} className="space-bar-logo-mark" />
        </SpaceLink>
      </div>

      <nav className="space-switch" aria-label="Spaces">
        {spaces.map(s => (
          <SpaceLink
            key={s.slug}
            href={s.href}
            className={`space-pill space-pill--${s.slug}${current === s.slug ? ' is-active' : ''}`}
            aria-current={current === s.slug ? 'page' : undefined}
          >
            {s.label}
          </SpaceLink>
        ))}
      </nav>

      <div className="space-bar-end">
        {sessionUser ? (
          <AccountMenu user={sessionUser} />
        ) : (
          <SpaceLink href="/login" className="space-bar-login">Log in</SpaceLink>
        )}
      </div>
    </header>
  );
}

function AccountMenu({ user }: { user: UserV2 }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const pathname = usePathname();
  const { links } = useHostLinks();

  // Close on navigation
  useEffect(() => { setOpen(false); }, [pathname]);

  // Close on outside click or Escape
  useEffect(() => {
    if (!open) return;
    function onDown(e: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);


  return (
    <div className="account-menu" ref={wrapRef}>
      <button
        className="account-avatar"
        onClick={() => setOpen(o => !o)}
        aria-expanded={open}
        aria-controls="account-menu-panel"
        aria-label={`Account menu for ${user.name}`}
      >
        {getInitials(user.name)}
      </button>

      {open && (
        <div className="account-menu-panel" id="account-menu-panel">
          <div className="account-menu-who">
            <span className="account-menu-name">{user.name}</span>
            <span className="account-menu-meta">
              {user.npEndorsement || 'NP'}{user.state ? ` · ${user.state}` : ''}
            </span>
          </div>
          <SpaceLink href="/profile/edit" className="account-menu-item">My profile</SpaceLink>
          <SpaceLink href="/dashboard/cpd" className="account-menu-item">CPD record</SpaceLink>
          {user.role === 'admin' && (
            <SpaceLink href="/admin" className="account-menu-item">Admin panel</SpaceLink>
          )}
          <button onClick={() => logOut(links)} className="account-menu-item account-menu-item--logout">Log out</button>
        </div>
      )}
    </div>
  );
}
