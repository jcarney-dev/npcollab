import { NextResponse, type NextRequest } from 'next/server';
import { previewSpacesUser } from '@/lib/spaces-server';
import { listCaseEntriesForExport, logCaseError } from '@/lib/cases';
import { renderCaseReport } from '@/lib/case-report';
import { generatedOnLabel, pdfResponse } from '@/lib/record-export';
import { isNpStandardKey } from '@/lib/record-rules';

// GET /api/record/cases/export/pdf[?standard=np_std_1]
// "Reflective case log" PDF of the signed-in member's entries, optionally
// only those mapped to one standard. Admin preview only while Record is
// hidden: anyone else gets a 404.
export async function GET(req: NextRequest) {
  const user = await previewSpacesUser();
  if (!user) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const raw = req.nextUrl.searchParams.get('standard');
  const standard = isNpStandardKey(raw) ? raw : null;

  try {
    const entries = await listCaseEntriesForExport(user.id, standard);
    const pdf = await renderCaseReport({ memberName: user.name, entries, standard, generatedOn: generatedOnLabel() });
    return pdfResponse(pdf, 'NPCollab-reflective-case-log.pdf');
  } catch (err) {
    await logCaseError('[record/cases/export/pdf]', err);
    return NextResponse.json({ error: 'Export failed' }, { status: 500 });
  }
}
