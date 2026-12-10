import { cache } from 'react';
import { eq } from 'drizzle-orm';
import { db } from './db';
import { getSession } from './session';
import { siteSettings, usersV2 } from './schema';
import { SPACES_PREVIEW_KEY } from './spaces';
import { toNpStatus, type NpStatus } from './np-status';

export interface PreviewSpacesUser {
  id: string;
  name: string;
}

/**
 * The signed-in user, but only when they are an approved, active admin in
 * users_v2 and the spaces_admin_preview flag is 'true'. Otherwise null. Any
 * failure (no session, database error) also returns null, so the preview
 * spaces stay hidden. The id comes from the session, never from the request.
 * Cached per request, so a layout and its page share one lookup.
 */
export const previewSpacesUser = cache(async (): Promise<PreviewSpacesUser | null> => {
  try {
    const session = await getSession();
    if (!session?.userId) return null;

    const [userRows, flagRows] = await Promise.all([
      db
        .select({ id: usersV2.id, name: usersV2.name, role: usersV2.role, active: usersV2.active, approved: usersV2.approved })
        .from(usersV2)
        .where(eq(usersV2.id, session.userId))
        .limit(1),
      db
        .select({ value: siteSettings.value })
        .from(siteSettings)
        .where(eq(siteSettings.key, SPACES_PREVIEW_KEY))
        .limit(1),
    ]);

    const user = userRows[0];
    if (user && user.active && user.approved && user.role === 'admin' && flagRows[0]?.value === 'true') {
      return { id: user.id, name: user.name };
    }
    return null;
  } catch {
    return null;
  }
});

/**
 * True only when the signed-in user is an approved, active admin in users_v2
 * and the spaces_admin_preview flag is 'true'. Any failure (no session,
 * database error) returns false, so the preview spaces stay hidden.
 */
export async function canSeePreviewSpaces(): Promise<boolean> {
  return (await previewSpacesUser()) !== null;
}

/**
 * The member's self-declared registration status (users_v2.np_status), or
 * null when it isn't set. Cached per request. Throws on a database error so
 * the caller can log it and say the record couldn't be loaded.
 */
export const memberNpStatus = cache(async (userId: string): Promise<NpStatus | null> => {
  const [row] = await db
    .select({ npStatus: usersV2.npStatus })
    .from(usersV2)
    .where(eq(usersV2.id, userId))
    .limit(1);
  return toNpStatus(row?.npStatus);
});
