import { NextRequest, NextResponse } from 'next/server';
import { previewSpacesUser } from '@/lib/spaces-server';
import { listEntriesForExport, logCpdError } from '@/lib/cpd';
import { activityTypeLabel } from '@/lib/cpd-shared';
import { toCsv } from '@/lib/csv';
import { currentRegistrationYear, parseRegistrationYear, registrationYearLabel } from '@/lib/record-rules';

// GET /api/record/cpd/export/csv?year=2026
// The signed-in member's own entries for one registration year. Admin preview
// only while Record is hidden: anyone else gets a 404.
export async function GET(req: NextRequest) {
  const user = await previewSpacesUser();
  if (!user) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const rawYear = req.nextUrl.searchParams.get('year');
  const year = rawYear === null ? currentRegistrationYear() : parseRegistrationYear(rawYear);
  if (year === null) return NextResponse.json({ error: 'Invalid year' }, { status: 400 });

  try {
    const entries = await listEntriesForExport(user.id, year);
    const csv = toCsv([
      ['Date', 'Title', 'Activity type', 'Provider', 'Hours', 'Source', 'Notes'],
      ...entries.map(e => [
        e.activityDate,
        e.title,
        activityTypeLabel(e.activityType),
        e.provider,
        e.hours,
        e.source === 'module' ? 'NPCollab module' : 'Manual entry',
        e.notes,
      ]),
    ]);

    const filename = `NPCollab-CPD-${registrationYearLabel(year).replace('–', '-')}.csv`;
    return new Response(csv, {
      status: 200,
      headers: {
        'Content-Type':        'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Cache-Control':       'private, no-store',
      },
    });
  } catch (err) {
    await logCpdError('[record/cpd/export/csv]', err);
    return NextResponse.json({ error: 'Export failed' }, { status: 500 });
  }
}
