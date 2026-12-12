import type { Metadata } from 'next';
// Internal paths; links to the right host when subdomains are on
import { SpaceLink as Link } from '@/components/HostLinks';
import { notFound } from 'next/navigation';
import { memberNpStatus, previewSpacesUser } from '@/lib/spaces-server';
import { latestEntries, logCpdError, npSpecificHoursForYear, totalHoursForYear, type CpdListEntry } from '@/lib/cpd';
import { formatHours } from '@/lib/cpd-shared';
import { NP_STATUSES, seesEndorsementProgress, type NpStatus } from '@/lib/np-status';
import { hoursInWindow } from '@/lib/practice-shared';
import { practicePeriodsEndingFrom, type PracticeWindowRow } from '@/lib/practice';
import { caseStandardsForYear, logCaseError } from '@/lib/cases';
import { coverageCounts } from '@/lib/cases-shared';
import {
  ENDORSEMENT_ADVANCED_HOURS,
  RECENCY_HOURS,
  currentRegistrationYear,
  npStandardLabel,
  registrationYearLabel,
  registrationYearLongLabel,
  todayIso,
  windowRange,
} from '@/lib/record-rules';
import CpdEntryList from '@/components/record/CpdEntryList';
import CpdTargetProgress from '@/components/record/CpdTargetProgress';
import { EndorsementCard, RecencyCard } from '@/components/record/PracticeWindowCards';

export const metadata: Metadata = { title: 'Record', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

export default async function RecordPage() {
  const user = await previewSpacesUser();
  if (!user) notFound();

  const year = currentRegistrationYear();
  const today = todayIso();
  const recencyWindow = windowRange(RECENCY_HOURS.windowYears, today);
  const endorsementWindow = windowRange(ENDORSEMENT_ADVANCED_HOURS.windowYears, today);
  const earliestStart = recencyWindow.start < endorsementWindow.start ? recencyWindow.start : endorsementWindow.start;

  let total = '0';
  let latest: CpdListEntry[] = [];
  let npStatus: NpStatus | null = null;
  let npSpecific = '0';
  let periods: PracticeWindowRow[] = [];
  let loadFailed = false;
  try {
    [total, latest, npStatus, npSpecific, periods] = await Promise.all([
      totalHoursForYear(user.id, year),
      latestEntries(user.id, 5),
      memberNpStatus(user.id),
      npSpecificHoursForYear(user.id, year),
      practicePeriodsEndingFrom(user.id, earliestStart),
    ]);
  } catch (err) {
    loadFailed = true;
    await logCpdError('[record]', err);
  }

  // Case log counts load on their own, so a failure here leaves the CPD and
  // practice cards in place. Same data and wording as the case log page.
  let caseRows: { standards: string[] }[] = [];
  let casesFailed = false;
  try {
    caseRows = await caseStandardsForYear(user.id, year);
  } catch (err) {
    casesFailed = true;
    await logCaseError('[record]', err);
  }
  const caseCoverage = coverageCounts(caseRows);

  const recencyHours = hoursInWindow(periods, recencyWindow);
  const advancedHours = hoursInWindow(periods.filter(p => p.category === 'advanced'), endorsementWindow);
  const statusLabel = NP_STATUSES.find(s => s.value === npStatus)?.label;

  return (
    <>
      <header className="record-head">
        <h1>Record</h1>
        <p>
          Your private record of CPD and practice hours. Learning you complete on NPCollab is added
          to your CPD automatically.
        </p>
      </header>

      {loadFailed && (
        <p className="record-alert record-alert--error" role="alert">
          Your record couldn’t be loaded. Please refresh the page.
        </p>
      )}

      {!loadFailed && npStatus === null && (
        <section className="record-card record-card--prompt" aria-label="Registration status">
          <p className="record-note">
            <strong>Set your registration status.</strong> This sets your CPD target and which tracker
            cards you see.
          </p>
          <Link href="/profile/edit" className="btn-record btn-record--small btn-record--secondary">
            Set your status
          </Link>
        </section>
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
        <CpdTargetProgress totalHours={total} npStatus={npStatus} npSpecificHours={npSpecific} />
        {statusLabel && (
          <p className="record-note">
            Your registration status: {statusLabel} (self-declared).{' '}
            <Link href="/profile/edit" className="record-link">Change</Link>
          </p>
        )}
      </section>

      <RecencyCard hours={recencyHours} window={recencyWindow} />

      {seesEndorsementProgress(npStatus) && (
        <EndorsementCard hours={advancedHours} window={endorsementWindow} />
      )}

      <section className="record-card" aria-labelledby="record-cases-heading">
        <div className="record-card-head">
          <div>
            <h2 id="record-cases-heading" className="record-card-title">
              Case log this registration year ({registrationYearLabel(year)})
            </h2>
            <p className="record-note">{registrationYearLongLabel(year)}</p>
          </div>
          <Link href="/record/cases" className="record-link">View case log</Link>
        </div>
        {casesFailed ? (
          <p className="record-alert record-alert--error" role="alert">
            Your entries couldn’t be loaded. Please refresh the page.
          </p>
        ) : (
          <>
            <p className="record-note">
              {caseRows.length} {caseRows.length === 1 ? 'entry' : 'entries'} in this year. An entry
              mapped to more than one standard is counted under each.
            </p>
            <ul className="case-coverage">
              {caseCoverage.map(row => (
                <li key={row.key} className="case-coverage-row">
                  <span className="case-coverage-name">{npStandardLabel(row.key)}</span>
                  <span className="case-coverage-count">
                    {row.count} {row.count === 1 ? 'entry' : 'entries'}
                  </span>
                </li>
              ))}
            </ul>
            <p className="record-fine-print">
              The counts show what you have logged; they don’t say whether a standard is met.
            </p>
          </>
        )}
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
