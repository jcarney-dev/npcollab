// The four NPCollab spaces shown in the top bar and the phone tab bar.
// Client-safe: no database imports here (see lib/spaces-server.ts).

/**
 * site_settings key. When its value is 'true', admins see the Record, Connect
 * and Events spaces (each a "coming soon" page). Members never see them, and
 * when the key is missing or not 'true', nobody does.
 */
export const SPACES_PREVIEW_KEY = 'spaces_admin_preview';

export type SpaceSlug = 'learn' | 'record' | 'connect' | 'events';

export interface Space {
  slug: SpaceSlug;
  label: string;
  href: string;
  /** Live for every member. Spaces that aren't live are admin previews. */
  live: boolean;
}

export const SPACES: Space[] = [
  { slug: 'learn',   label: 'Learn',   href: '/',        live: true },
  { slug: 'record',  label: 'Record',  href: '/record',  live: false },
  { slug: 'connect', label: 'Connect', href: '/connect', live: false },
  { slug: 'events',  label: 'Events',  href: '/events',  live: false },
];

/** Spaces a user may see: Learn always, the others only when previews are on. */
export function visibleSpaces(showPreviewSpaces: boolean): Space[] {
  return SPACES.filter(s => s.live || showPreviewSpaces);
}

/** Which space a path belongs to. Everything outside the preview spaces is Learn. */
export function spaceForPath(pathname: string): SpaceSlug {
  for (const s of SPACES) {
    if (s.slug === 'learn') continue;
    if (pathname === s.href || pathname.startsWith(s.href + '/')) return s.slug;
  }
  return 'learn';
}
