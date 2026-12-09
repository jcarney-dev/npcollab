import { eq } from 'drizzle-orm';
import { db } from './db';
import { getSession } from './session';
import { siteSettings, usersV2 } from './schema';
import { SPACES_PREVIEW_KEY } from './spaces';

/**
 * True only when the signed-in user is an approved, active admin in users_v2
 * and the spaces_admin_preview flag is 'true'. Any failure (no session,
 * database error) returns false, so the preview spaces stay hidden.
 */
export async function canSeePreviewSpaces(): Promise<boolean> {
  try {
    const session = await getSession();
    if (!session?.userId) return false;

    const [userRows, flagRows] = await Promise.all([
      db
        .select({ role: usersV2.role, active: usersV2.active, approved: usersV2.approved })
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
    return Boolean(
      user && user.active && user.approved && user.role === 'admin' && flagRows[0]?.value === 'true',
    );
  } catch {
    return false;
  }
}
