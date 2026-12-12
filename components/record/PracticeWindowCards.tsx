// Internal paths; links to the right host when subdomains are on
import { SpaceLink as Link } from '@/components/HostLinks';
import { formatIsoDate } from '@/lib/cpd-shared';
import { PRACTICE_WINDOW_NOTE, formatPracticeHours } from '@/lib/practice-shared';
import {
  ENDORSEMENT_ADVANCED_HOURS,
  RECENCY_HOURS,
  RECENCY_RECORD_KEEPING_YEARS,
  TARGET_NOT_VERIFIED,
  verifiedValue,
  type WindowedFigure,
} from '@/lib/record-rules';

// Practice-hours cards for the Record overview. They say how many hours are
// recorded, and compare against a figure only once it is verified (see
// lib/record-rules.ts). They never say whether a requirement is satisfied.

const linkProps = { target: '_blank', rel: 'noopener noreferrer', className: 'record-link' } as const;

interface WindowCardProps {
  /** Hours inside the window, unrounded. */
  hours: number;
  window: { start: string; end: string };
}

function HoursAgainstFigure({
  hours,
  figure,
  label,
  sourceLabel,
}: {
  hours: number;
  figure: WindowedFigure;
  label: string;
  sourceLabel: string;
}) {
  const target = verifiedValue(figure);
  if (target === null || target <= 0) {
    return (
      <>
        <p className="record-unverified">{TARGET_NOT_VERIFIED}</p>
        {figure.sourceUrl && (
          <p className="record-note record-target-note">
            See the <a href={figure.sourceUrl} {...linkProps}>{sourceLabel}</a>.
          </p>
        )}
      </>
    );
  }

  const pct = Math.max(0, Math.min(100, Math.round((hours / target) * 100)));
  return (
    <div className="record-progress-wrap">
      <div
        className="record-progress"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={target}
        aria-valuenow={Math.min(Math.round(hours * 10) / 10, target)}
        aria-label={label}
      >
        <div className="record-progress-bar" style={{ width: `${pct}%` }} />
      </div>
      <p className="record-note">
        {formatPracticeHours(hours)} of {formatPracticeHours(target)} hours
      </p>
      <p className="record-note record-target-note">
        Figure from the{' '}
        {figure.sourceUrl ? <a href={figure.sourceUrl} {...linkProps}>{sourceLabel}</a> : sourceLabel}, verified{' '}
        {formatIsoDate(figure.verifiedOn ?? '')}. Check the NMBA website for the current requirement.
      </p>
    </div>
  );
}

function WindowDates({ window }: { window: { start: string; end: string } }) {
  return (
    <p className="record-note">
      {formatIsoDate(window.start)} to {formatIsoDate(window.end)}
    </p>
  );
}

/** Hours of practice (any category) in the recency window. Shown to everyone. */
export function RecencyCard({ hours, window }: WindowCardProps) {
  const years = RECENCY_HOURS.windowYears;
  const target = verifiedValue(RECENCY_HOURS);
  const keepYears = verifiedValue(RECENCY_RECORD_KEEPING_YEARS);
  return (
    <section className="record-card" aria-labelledby="record-recency-heading">
      <div className="record-card-head">
        <div>
          <h2 id="record-recency-heading" className="record-card-title">Recency of practice</h2>
          <WindowDates window={window} />
        </div>
        <Link href="/record/practice/new" className="btn-record">Add practice entry</Link>
      </div>
      <p className="record-stat">
        <span className="record-stat-value">{formatPracticeHours(hours)}</span>{' '}
        <span className="record-stat-unit">
          {Math.round(hours * 10) / 10 === 1 ? 'hour' : 'hours'} recorded in the last {years} years
        </span>
      </p>
      <HoursAgainstFigure
        hours={hours}
        figure={RECENCY_HOURS}
        label={`Practice hours in the last ${years} years`}
        sourceLabel="NMBA recency of practice standard"
      />
      {target !== null && (
        <p className="record-note">
          {formatPracticeHours(target)} hours in {years} years is the usual measure. The standard also
          accepts an NMBA-approved program or assessment, or a period of supervised practice.
        </p>
      )}
      <p className="record-note">
        Endorsed nurse practitioners need recency of practice at nurse practitioner level to keep
        their endorsement.
      </p>
      {keepYears !== null && (
        <p className="record-note">Records should be kept for {keepYears} years in case of audit.</p>
      )}
      <p className="record-fine-print">
        These are the hours you have recorded yourself. This is not an assessment of whether you
        meet the standard. {PRACTICE_WINDOW_NOTE}
      </p>
    </section>
  );
}

/** Advanced practice hours in the endorsement window. NP students, transitional NPs and RNs working towards endorsement. */
export function EndorsementCard({ hours, window }: WindowCardProps) {
  const years = ENDORSEMENT_ADVANCED_HOURS.windowYears;
  return (
    <section className="record-card" aria-labelledby="record-endorsement-heading">
      <div className="record-card-head">
        <div>
          <p className="record-eyebrow">For applying for NP endorsement</p>
          <h2 id="record-endorsement-heading" className="record-card-title">Advanced practice hours</h2>
          <WindowDates window={window} />
        </div>
      </div>
      <p className="record-stat">
        <span className="record-stat-value">{formatPracticeHours(hours)}</span>{' '}
        <span className="record-stat-unit">
          {Math.round(hours * 10) / 10 === 1 ? 'hour' : 'hours'} of advanced practice recorded in the last {years} years
        </span>
      </p>
      <HoursAgainstFigure
        hours={hours}
        figure={ENDORSEMENT_ADVANCED_HOURS}
        label={`Advanced practice hours in the last ${years} years`}
        sourceLabel="NMBA guidelines on endorsement as a nurse practitioner"
      />
      <p className="record-fine-print">{PRACTICE_WINDOW_NOTE} Only entries in the Advanced practice category count here.</p>
    </section>
  );
}
