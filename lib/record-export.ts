import { RECORD_TIME_ZONE } from './record-rules';

/** "12 December 2026", in the Record time zone. */
export function generatedOnLabel(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-AU', {
    timeZone: RECORD_TIME_ZONE,
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(now);
}

/** A PDF buffer as a download response. */
export function pdfResponse(pdf: Buffer, filename: string): Response {
  const body = (pdf.buffer as ArrayBuffer).slice(pdf.byteOffset, pdf.byteOffset + pdf.byteLength);
  return new Response(body, {
    status: 200,
    headers: {
      'Content-Type':        'application/pdf',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Content-Length':      String(pdf.byteLength),
      'Cache-Control':       'private, no-store',
    },
  });
}
