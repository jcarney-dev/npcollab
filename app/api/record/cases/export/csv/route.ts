import { NextResponse, type NextRequest } from 'next/server';
import { previewSpacesUser } from '@/lib/spaces-server';
import { listCaseEntriesForExport, logCaseError } from '@/lib/cases';
import { isNpStandardKey, npStandardLabel } from '@/lib/record-rules';
import { toCsv } from '@/lib/csv';
import { CASE_LOG_FOOTER, CASE_LOG_TITLE } from '@/lib/cases-shared';

// GET /api/record/cases/export/csv[?standard=np_std_1]
// The signed-in member's case log entries, oldest first, optionally only
// those mapped to one standard. Admin preview only while Record is hidden:
// anyone else gets a 404. Cells go through lib/csv.ts (formula guard).
export async function GET(req: NextRequest) {
  const user = await previewSpacesUser();
  if (!user) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const raw = req.nextUrl.searchParams.get('standard');
  const standard = isNpStandardKey(raw) ? raw : null;

  try {
    const entries = await listCaseEntriesForExport(user.id, standard);
    const csv = toCsv([
      ['Date', 'Title', 'Setting', 'Standards', 'Summary', 'Reflection', 'Learning'],
      ...entries.map(e => [
        e.entryDate,
        e.title,
        e.setting,
        e.standards.map(npStandardLabel).join('; '),
        e.summary,
        e.reflection,
        e.learning,
      ]),
      [],
      [CASE_LOG_TITLE],
      [CASE_LOG_FOOTER],
    ]);

    return new Response(csv, {
      status: 200,
      headers: {
        'Content-Type':        'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="NPCollab-reflective-case-log.csv"',
        'Cache-Control':       'private, no-store',
      },
    });
  } catch (err) {
    await logCaseError('[record/cases/export/csv]', err);
    return NextResponse.json({ error: 'Export failed' }, { status: 500 });
  }
}
