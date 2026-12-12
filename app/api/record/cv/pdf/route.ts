import { NextResponse, type NextRequest } from 'next/server';
import { previewSpacesUser } from '@/lib/spaces-server';
import { loadCvData, logCvError } from '@/lib/cv';
import { renderCvReport } from '@/lib/cv-report';
import { hasAnySection, parseCvSelection } from '@/lib/cv-shared';
import { generatedOnLabel, pdfResponse } from '@/lib/record-export';

// GET /api/record/cv/pdf?profile=1&practice=1&cpd=1&cases=1&caseText=1
// A CV PDF of the sections the member ticked on /record/cv, built from data
// already in Record. Nothing is stored. Admin preview only while Record is
// hidden: anyone else gets a 404.
export async function GET(req: NextRequest) {
  const user = await previewSpacesUser();
  if (!user) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const selection = parseCvSelection(name => req.nextUrl.searchParams.get(name));
  if (!hasAnySection(selection)) {
    return NextResponse.redirect(new URL('/record/cv?error=none', req.nextUrl), 303);
  }

  try {
    const data = await loadCvData(user.id, selection);
    const pdf = await renderCvReport({ memberName: user.name, selection, data, generatedOn: generatedOnLabel() });
    return pdfResponse(pdf, 'NPCollab-CV.pdf');
  } catch (err) {
    await logCvError('[record/cv/pdf]', err);
    return NextResponse.json({ error: 'Export failed' }, { status: 500 });
  }
}
