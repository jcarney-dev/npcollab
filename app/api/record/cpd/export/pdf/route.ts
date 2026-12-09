import { NextRequest, NextResponse } from 'next/server';
import { previewSpacesUser } from '@/lib/spaces-server';
import { listEntriesForExport, logCpdError, totalHoursForYear } from '@/lib/cpd';
import { renderCpdReport } from '@/lib/cpd-report';
import {
  RECORD_TIME_ZONE,
  currentRegistrationYear,
  parseRegistrationYear,
  registrationYearLabel,
  registrationYearLongLabel,
} from '@/lib/record-rules';

// GET /api/record/cpd/export/pdf?year=2026
// The signed-in member's own entries for one registration year. Admin preview
// only while Record is hidden: anyone else gets a 404.
export async function GET(req: NextRequest) {
  const user = await previewSpacesUser();
  if (!user) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const rawYear = req.nextUrl.searchParams.get('year');
  const year = rawYear === null ? currentRegistrationYear() : parseRegistrationYear(rawYear);
  if (year === null) return NextResponse.json({ error: 'Invalid year' }, { status: 400 });

  try {
    const [entries, totalHours] = await Promise.all([
      listEntriesForExport(user.id, year),
      totalHoursForYear(user.id, year),
    ]);

    const generatedOn = new Intl.DateTimeFormat('en-AU', {
      timeZone: RECORD_TIME_ZONE,
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(new Date());

    const pdf = await renderCpdReport({
      memberName: user.name,
      yearLabel:  registrationYearLabel(year),
      yearRange:  registrationYearLongLabel(year),
      entries,
      totalHours,
      generatedOn,
    });

    const body = (pdf.buffer as ArrayBuffer).slice(pdf.byteOffset, pdf.byteOffset + pdf.byteLength);
    const filename = `NPCollab-CPD-${registrationYearLabel(year).replace('–', '-')}.pdf`;
    return new Response(body, {
      status: 200,
      headers: {
        'Content-Type':        'application/pdf',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Content-Length':      String(pdf.byteLength),
        'Cache-Control':       'private, no-store',
      },
    });
  } catch (err) {
    await logCpdError('[record/cpd/export/pdf]', err);
    return NextResponse.json({ error: 'Export failed' }, { status: 500 });
  }
}
