import { NextResponse } from 'next/server';
import { previewSpacesUser } from '@/lib/spaces-server';
import { listPracticeEntriesForExport, logPracticeError, practiceTotalsByCategory } from '@/lib/practice';
import { renderPracticeReport } from '@/lib/practice-report';
import { RECORD_TIME_ZONE } from '@/lib/record-rules';

// GET /api/record/practice/export/pdf
// All of the signed-in member's practice entries, with totals by category.
// Admin preview only while Record is hidden: anyone else gets a 404.
export async function GET() {
  const user = await previewSpacesUser();
  if (!user) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  try {
    const [entries, totals] = await Promise.all([
      listPracticeEntriesForExport(user.id),
      practiceTotalsByCategory(user.id),
    ]);

    const generatedOn = new Intl.DateTimeFormat('en-AU', {
      timeZone: RECORD_TIME_ZONE,
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(new Date());

    const pdf = await renderPracticeReport({ memberName: user.name, entries, totals, generatedOn });

    const body = (pdf.buffer as ArrayBuffer).slice(pdf.byteOffset, pdf.byteOffset + pdf.byteLength);
    return new Response(body, {
      status: 200,
      headers: {
        'Content-Type':        'application/pdf',
        'Content-Disposition': 'attachment; filename="NPCollab-practice-history.pdf"',
        'Content-Length':      String(pdf.byteLength),
        'Cache-Control':       'private, no-store',
      },
    });
  } catch (err) {
    await logPracticeError('[record/practice/export/pdf]', err);
    return NextResponse.json({ error: 'Export failed' }, { status: 500 });
  }
}
