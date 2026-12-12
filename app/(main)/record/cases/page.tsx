import type { Metadata } from 'next';
// Internal paths; links to the right host when subdomains are on
import { SpaceLink as Link } from '@/components/HostLinks';
import { notFound } from 'next/navigation';
import { spaceHref } from '@/lib/hosts-server';
import { previewSpacesUser } from '@/lib/spaces-server';
import { caseStandardsForYear, listCaseEntries, logCaseError, type CaseListEntry } from '@/lib/cases';
import { coverageCounts } from '@/lib/cases-shared';
import {
  NP_STANDARDS,
  NP_STANDARDS_SOURCE,
  currentRegistrationYear,
  isNpStandardKey,
  npStandardLabel,
  registrationYearLabel,
  registrationYearLongLabel,
} from '@/lib/record-rules';
import CaseEntryList from '@/components/record/CaseEntryList';
import CasePrivacyWarning from '@/components/record/CasePrivacyWarning';

export const metadata: Metadata = { title: 'Case log | Record', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

export default async function RecordCasesPage({
  searchParams,
}: {
  searchParams: Promise<{ standard?: string; saved?: string; deleted?: string; error?: string }>;
}) {
  const user = await previewSpacesUser();
  if (!user) notFound();

  const params = await searchParams;
  // Only a known key filters; anything else shows every entry.
  const standard = isNpStandardKey(params.standard) ? params.standard : null;
  const year = currentRegistrationYear();

  let entries: CaseListEntry[] = [];
  let yearRows: { standards: string[] }[] = [];
  let loadFailed = false;
  try {
    [entries, yearRows] = await Promise.all([
      listCaseEntries(user.id, standard),
      caseStandardsForYear(user.id, year),
    ]);
  } catch (err) {
    loadFailed = true;
    await logCaseError('[record/cases]', err);
  }

  const coverage = coverageCounts(yearRows);
  const exportQuery = standard ? `?standard=${encodeURIComponent(standard)}` : '';

  return (
    <>
      <header className="record-head">
        <h1>Case log</h1>
        <p>
          A reflective journal of your learning from practice, mapped to the NP standards for
          practice. It is not a patient record.
        </p>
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

      <CasePrivacyWarning />

      <section className="record-card" aria-labelledby="case-coverage-heading">
        <h2 id="case-coverage-heading" className="record-card-title">
          Entries by standard this registration year ({registrationYearLabel(year)})
        </h2>
        <p className="record-note">
          {registrationYearLongLabel(year)}. {yearRows.length} {yearRows.length === 1 ? 'entry' : 'entries'} in
          this year. An entry mapped to more than one standard is counted under each.
        </p>
        <ul className="case-coverage">
          {coverage.map(row => (
            <li key={row.key} className="case-coverage-row">
              <span className="case-coverage-name">{npStandardLabel(row.key)}</span>
              <span className="case-coverage-count">
                {row.count} {row.count === 1 ? 'entry' : 'entries'}
              </span>
            </li>
          ))}
        </ul>
        <p className="record-fine-print">
          Standards are the NMBA{' '}
          <a href={NP_STANDARDS_SOURCE.sourceUrl} target="_blank" rel="noopener noreferrer" className="record-link">
            Nurse practitioner standards for practice
          </a>.
        </p>
      </section>

      <div className="record-toolbar">
        <form method="GET" action={await spaceHref('/record/cases')} className="record-year-form">
          <label htmlFor="standard">Standard</label>
          <div className="record-year-controls">
            <select id="standard" name="standard" defaultValue={standard ?? ''}>
              <option value="">All standards</option>
              {NP_STANDARDS.map(s => (
                <option key={s.key} value={s.key}>{s.shortLabel}: {s.name}</option>
              ))}
            </select>
            <button type="submit" className="btn-record btn-record--secondary">Show</button>
          </div>
        </form>
        <div className="record-toolbar-actions">
          <Link href="/record/cases/new" className="btn-record">Add case log entry</Link>
          <a href={`/api/record/cases/export/csv${exportQuery}`} className="btn-record btn-record--secondary" download>
            Export CSV
          </a>
          <a href={`/api/record/cases/export/pdf${exportQuery}`} className="btn-record btn-record--secondary" download>
            Export PDF
          </a>
        </div>
      </div>

      <section className="record-card" aria-labelledby="case-all-heading">
        <h2 id="case-all-heading" className="record-card-title">
          {standard ? npStandardLabel(standard) : 'All entries'}
        </h2>
        <p className="record-note">
          {entries.length} {entries.length === 1 ? 'entry' : 'entries'}, newest first.
          {standard && (
            <> <Link href="/record/cases" className="record-link">Show all</Link></>
          )}
        </p>
        {entries.length === 0 ? (
          <p className="record-empty">
            {standard ? 'No entries mapped to this standard yet.' : 'No case log entries yet.'}
          </p>
        ) : (
          <CaseEntryList entries={entries} />
        )}
      </section>

      <p className="record-note">
        This is a self-reported reflective record. The counts show what you have logged; they don’t
        say whether a standard is met.
      </p>
    </>
  );
}
