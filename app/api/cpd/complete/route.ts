import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { moduleCompletions } from '@/lib/schema';
import { getSession } from '@/lib/session';
import { and, eq, desc } from 'drizzle-orm';
import { logCpdError, recordModulePass } from '@/lib/cpd';
import { moduleBySlug } from '@/lib/modules';

export async function POST(req: NextRequest) {
  // Validate session
  const session = await getSession();
  if (!session || !session.userId) {
    return NextResponse.json({ error: 'Unauthorised' }, { status: 401 });
  }

  // Parse body. Any module_name in the body is ignored: the stored name is
  // recordName from lib/modules.ts, so no client-supplied text is written.
  let body: { module_slug?: unknown; quiz_score?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
  }

  const { module_slug, quiz_score } = body;

  if (!module_slug || typeof quiz_score !== 'number') {
    return NextResponse.json(
      { error: 'Missing required fields: module_slug, quiz_score' },
      { status: 400 }
    );
  }

  if (quiz_score < 0 || quiz_score > 100) {
    return NextResponse.json({ error: 'quiz_score must be between 0 and 100' }, { status: 400 });
  }

  // Checked before any database call, so a malformed or unknown slug can't
  // reach the queries below.
  const mod = moduleBySlug(module_slug);
  if (!mod) {
    return NextResponse.json({ error: 'Unknown module' }, { status: 400 });
  }

  const passed = quiz_score >= 80;
  const userId = session.userId;

  // Check if user has already passed this module. On failure only the
  // database error code is logged, never the module slug or name.
  let existing: { id: string }[];
  try {
    existing = await db
      .select({ id: moduleCompletions.id })
      .from(moduleCompletions)
      .where(
        and(
          eq(moduleCompletions.userId, userId),
          eq(moduleCompletions.moduleSlug, mod.slug),
          eq(moduleCompletions.passed, true)
        )
      )
      .orderBy(desc(moduleCompletions.completedAt))
      .limit(1);
  } catch (err) {
    await logCpdError('[cpd/complete]', err);
    return NextResponse.json({ error: 'Could not check your completion' }, { status: 500 });
  }

  const alreadyPassed = existing.length > 0;
  const existingCompletionId = alreadyPassed ? existing[0].id : null;

  // Record the attempt — skip if already passed and this attempt also passes
  // (don't create duplicate "passed" completions; still record failed attempts)
  let newCompletionId: string | null = null;
  let firstCompletion = false;
  if (passed && !alreadyPassed) {
    // First pass: the completion and its CPD entry are written together, and
    // a retry or double submit can't create a second of either (lib/cpd.ts).
    try {
      const result = await recordModulePass({
        userId,
        moduleSlug: mod.slug,
        moduleName: mod.recordName,
        quizScore: quiz_score,
      });
      newCompletionId = result.completionId;
      firstCompletion = result.firstPass;
    } catch (err) {
      await logCpdError('[cpd/complete]', err);
      return NextResponse.json({ error: 'Could not record completion' }, { status: 500 });
    }
  } else if (!passed) {
    // Failed attempt: recorded as before, with no CPD entry.
    try {
      const inserted = await db
        .insert(moduleCompletions)
        .values({
          userId,
          moduleSlug: mod.slug,
          moduleName: mod.recordName,
          quizScore: quiz_score,
          passed,
          cpdHours: '1.00',
        })
        .returning({ id: moduleCompletions.id });
      newCompletionId = inserted[0]?.id ?? null;
    } catch (err) {
      await logCpdError('[cpd/complete]', err);
      return NextResponse.json({ error: 'Could not record your attempt' }, { status: 500 });
    }
  }

  // completionId for certificate: use new record if first pass, else existing pass record
  const completionId = passed ? (newCompletionId ?? existingCompletionId) : null;

  return NextResponse.json({
    success: true,
    passed,
    firstCompletion,
    completionId,
  });
}
