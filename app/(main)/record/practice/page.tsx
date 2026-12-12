import type { Metadata } from 'next';
// Internal paths; links to the right host when subdomains are on
import { SpaceLink as Link } from '@/components/HostLinks';
import { notFound } from 'next/navigation';
import { previewSpacesUser } from '@/lib/spaces-server';
import { listPracticeEntries, logPracticeError, practiceTotalsByCategory, type PracticeListEntry } from '@/lib/practice';
import { formatPracticeHours } from '@/lib/practice-shared';
import PracticeEntryList from '@/components/record/PracticeEntryList';

export const metadata: Metadata = { title: 'Practice | Record', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

export default async function RecordPracticePage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; deleted?: string; error?: string }>;
}) {
  const user = await previewSpacesUser();
  if (!user) notFound();

  const params = await searchParams;

  let entries: PracticeListEntry[] = [];
  let totals = { general: '0', advanced: '0', all: '0' };
  let loadFailed = false;
  try {
    [entries, totals] = await Promise.all([
      listPracticeEntries(user.id),
      practiceTotalsByCategory(user.id),
    ]);
  } catch (err) {
    loadFailed = true;
    await logPracticeError('[record/practice]', err);
  }

  return (
    <>
      <header className="record-head">
        <h1>Practice</h1>
        <p>Your periods of practice: where you worked, your role and the hours you worked.</p>
      </header>

      {params.saved === '1' && <p className="record-alert" role="status">Entry saved.</p>}
      {params.deleted === '1' && <p className="record-alert" role="status">Entry deleted.</p>}
      {params.error === 'delete' && (
        <p className="record-alert record-alert--error" role="alert">The entry couldn’t be deleted. Please try again.</p>
      )}
      {loadFailed && (
        <p className="record-alert record-alert--error" role="alert">
          Your entries couldn’t be loaded. Please refresh the page.
        </p>
      )}

      <div className="record-toolbar">
        <div className="record-toolbar-actions">
          <Link href="/record/practice/new" className="btn-record">Add practice entry</Link>
          <a href="/api/record/practice/export/csv" className="btn-record btn-record--secondary" download>
            Export CSV
          </a>
          <a href="/api/record/practice/export/pdf" className="btn-record btn-record--secondary" download>
            Export PDF
          </a>
        </div>
      </div>

      <section className="record-card" aria-labelledby="practice-all-heading">
        <div className="record-card-head">
          <div>
            <h2 id="practice-all-heading" className="record-card-title">All practice</h2>
            <p className="record-note">
              General nursing practice: {formatPracticeHours(totals.general)} hours. Advanced practice:{' '}
              {formatPracticeHours(totals.advanced)} hours.
            </p>
          </div>
          <p className="record-stat record-stat--compact">
            <span className="record-stat-value">{formatPracticeHours(totals.all)}</span>{' '}
            <span className="record-stat-unit">{Number(totals.all) === 1 ? 'hour' : 'hours'}</span>
          </p>
        </div>

        {entries.length === 0 ? (
          <p className="record-empty">No practice entries yet.</p>
        ) : (
          <PracticeEntryList entries={entries} />
        )}
      </section>

      <p className="record-note">
        Hours are as you enter them. This is a self-reported record, not a document signed by an
        employer.
      </p>
    </>
  );
}
