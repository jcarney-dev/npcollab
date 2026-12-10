import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { previewSpacesUser } from '@/lib/spaces-server';
import { latestEntries, logCpdError, totalHoursForYear, type CpdListEntry } from '@/lib/cpd';
import { formatHours } from '@/lib/cpd-shared';
import { currentRegistrationYear, registrationYearLabel, registrationYearLongLabel } from '@/lib/record-rules';
import CpdEntryList from '@/components/record/CpdEntryList';
import CpdTargetProgress from '@/components/record/CpdTargetProgress';

export const metadata: Metadata = { title: 'Record', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

export default async function RecordPage() {
  const user = await previewSpacesUser();
  if (!user) notFound();

  const year = currentRegistrationYear();
  let total = '0';
  let latest: CpdListEntry[] = [];
  let loadFailed = false;
  try {
    [total, latest] = await Promise.all([
      totalHoursForYear(user.id, year),
      latestEntries(user.id, 5),
    ]);
  } catch (err) {
    loadFailed = true;
    await logCpdError('[record]', err);
  }

  return (
    <>
      <header className="record-head">
        <h1>Record</h1>
        <p>Your private record of CPD. Learning you complete on NPCollab is added automatically.</p>
      </header>

      {loadFailed && (
        <p className="record-alert record-alert--error" role="alert">
          Your record couldn’t be loaded. Please refresh the page.
        </p>
      )}

      <section className="record-card" aria-labelledby="record-year-heading">
        <div className="record-card-head">
          <div>
            <h2 id="record-year-heading" className="record-card-title">
              CPD this registration year ({registrationYearLabel(year)})
            </h2>
            <p className="record-note">{registrationYearLongLabel(year)}</p>
          </div>
          <Link href="/record/cpd/new" className="btn-record">Add CPD entry</Link>
        </div>
        <p className="record-stat">
          <span className="record-stat-value">{formatHours(total)}</span>{' '}
          <span className="record-stat-unit">{Number(total) === 1 ? 'hour' : 'hours'}</span>
        </p>
        <CpdTargetProgress totalHours={total} />
      </section>

      <section className="record-card" aria-labelledby="record-latest-heading">
        <div className="record-card-head">
          <h2 id="record-latest-heading" className="record-card-title">Latest entries</h2>
          <Link href="/record/cpd" className="record-link">View all CPD</Link>
        </div>
        {latest.length === 0 ? (
          <p className="record-empty">
            No entries yet. Add an activity, or pass a module quiz and it will be added for you.
          </p>
        ) : (
          <CpdEntryList entries={latest} />
        )}
      </section>
    </>
  );
}
