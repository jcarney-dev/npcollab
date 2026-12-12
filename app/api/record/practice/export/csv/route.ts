import { NextResponse } from 'next/server';
import { previewSpacesUser } from '@/lib/spaces-server';
import { listPracticeEntriesForExport, logPracticeError, practiceTotalsByCategory } from '@/lib/practice';
import { PRACTICE_HOURS_DECIMALS, practiceCategoryLabel } from '@/lib/practice-shared';
import { csvHours, toCsv } from '@/lib/csv';

// GET /api/record/practice/export/csv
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
    // Every hours cell, totals included, in one format: plain, one decimal place.
    const hours = (value: string) => csvHours(value, PRACTICE_HOURS_DECIMALS);
    const csv = toCsv([
      ['Period start', 'Period end', 'Workplace', 'Role', 'Category', 'Hours', 'Notes'],
      ...entries.map(e => [
        e.periodStart,
        e.periodEnd,
        e.workplace,
        e.role,
        practiceCategoryLabel(e.category),
        hours(e.hours),
        e.notes,
      ]),
      [],
      ['Total', '', '', '', practiceCategoryLabel('general'), hours(totals.general), ''],
      ['Total', '', '', '', practiceCategoryLabel('advanced'), hours(totals.advanced), ''],
      ['Total', '', '', '', 'All categories', hours(totals.all), ''],
    ]);

    return new Response(csv, {
      status: 200,
      headers: {
        'Content-Type':        'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="NPCollab-practice-history.csv"',
        'Cache-Control':       'private, no-store',
      },
    });
  } catch (err) {
    await logPracticeError('[record/practice/export/csv]', err);
    return NextResponse.json({ error: 'Export failed' }, { status: 500 });
  }
}
