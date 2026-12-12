import type { Metadata } from 'next';
// Internal paths; links to the right host when subdomains are on
import { SpaceLink as Link } from '@/components/HostLinks';
import { notFound } from 'next/navigation';
import { spaceHref } from '@/lib/hosts-server';
import { memberNpStatus, previewSpacesUser } from '@/lib/spaces-server';
import type { NpStatus } from '@/lib/np-status';
import {
  listEntriesForYear,
  logCpdError,
  npSpecificHoursForYear,
  registrationYearsWithEntries,
  totalHoursForYear,
  type CpdListEntry,
} from '@/lib/cpd';
import { formatHours } from '@/lib/cpd-shared';
import {
  currentRegistrationYear,
  parseRegistrationYear,
  registrationYearLabel,
  registrationYearLongLabel,
} from '@/lib/record-rules';
import CpdEntryList from '@/components/record/CpdEntryList';
import CpdTargetProgress from '@/components/record/CpdTargetProgress';

export const metadata: Metadata = { title: 'CPD | Record', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

export default async function RecordCpdPage({
  searchParams,
}: {
  searchParams: Promise<{ year?: string; saved?: string; deleted?: string; error?: string }>;
}) {
  const user = await previewSpacesUser();
  if (!user) notFound();

  const params = await searchParams;
  const year = parseRegistrationYear(params.year) ?? currentRegistrationYear();

  let entries: CpdListEntry[] = [];
  let total = '0';
  let years: number[] = [currentRegistrationYear()];
  let npStatus: NpStatus | null = null;
  let npSpecific = '0';
  let loadFailed = false;
  try {
    [entries, total, years, npStatus, npSpecific] = await Promise.all([
      listEntriesForYear(user.id, year),
      totalHoursForYear(user.id, year),
      registrationYearsWithEntries(user.id),
      memberNpStatus(user.id),
      npSpecificHoursForYear(user.id, year),
    ]);
  } catch (err) {
    loadFailed = true;
    await logCpdError('[record/cpd]', err);
  }
  if (!years.includes(year)) years = [...years, year].sort((a, b) => b - a);

  const exportQuery = `year=${year}`;

  return (
    <>
      <header className="record-head">
        <h1>CPD</h1>
        <p>Everything you’ve logged, by registration year (1 June to 31 May).</p>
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
        <form method="GET" action={await spaceHref('/record/cpd')} className="record-year-form">
          <label htmlFor="year">Registration year</label>
          <div className="record-year-controls">
            <select id="year" name="year" defaultValue={String(year)}>
              {years.map(y => (
                <option key={y} value={y}>{registrationYearLabel(y)}</option>
              ))}
            </select>
            <button type="submit" className="btn-record btn-record--secondary">Show</button>
          </div>
        </form>
        <div className="record-toolbar-actions">
          <Link href="/record/cpd/new" className="btn-record">Add CPD entry</Link>
          <a href={`/api/record/cpd/export/csv?${exportQuery}`} className="btn-record btn-record--secondary" download>
            Export CSV
          </a>
          <a href={`/api/record/cpd/export/pdf?${exportQuery}`} className="btn-record btn-record--secondary" download>
            Export PDF
          </a>
        </div>
      </div>

      <section className="record-card" aria-labelledby="cpd-year-heading">
        <div className="record-card-head">
          <div>
            <h2 id="cpd-year-heading" className="record-card-title">{registrationYearLabel(year)}</h2>
            <p className="record-note">{registrationYearLongLabel(year)}</p>
          </div>
          <p className="record-stat record-stat--compact">
            <span className="record-stat-value">{formatHours(total)}</span>{' '}
            <span className="record-stat-unit">{Number(total) === 1 ? 'hour' : 'hours'}</span>
          </p>
        </div>
        <CpdTargetProgress totalHours={total} npStatus={npStatus} npSpecificHours={npSpecific} />

        {entries.length === 0 ? (
          <p className="record-empty">No entries in this registration year.</p>
        ) : (
          <CpdEntryList entries={entries} manageYear={year} showNotes />
        )}
      </section>

      <p className="record-note">
        Entries from NPCollab modules are added when you pass the quiz. You can delete them but not
        edit them. Module certificates are on your{' '}
        <Link href="/dashboard/cpd" className="record-link">CPD record page</Link>.
      </p>
    </>
  );
}
