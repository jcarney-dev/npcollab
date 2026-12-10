import {
  GENERAL_CPD_HOURS,
  NP_ADDITIONAL_CPD_HOURS,
  TARGET_NOT_VERIFIED,
  annualCpdHoursTarget,
  isEndorsedNp,
  verifiedValue,
} from '@/lib/record-rules';
import { formatHours, formatIsoDate } from '@/lib/cpd-shared';
import type { NpStatus } from '@/lib/np-status';

const linkProps = { target: '_blank', rel: 'noopener noreferrer', className: 'record-link' } as const;

interface CpdTargetProgressProps {
  totalHours: string;
  /** The member's self-declared status. Null keeps the general target. */
  npStatus: NpStatus | null;
  /** Hours flagged NP-specific this registration year (shown to endorsed NPs). */
  npSpecificHours?: string;
}

/**
 * Hours against the annual CPD target, with a note on where the target comes
 * from. While a figure it needs is unverified (see lib/record-rules.ts) it
 * shows "Target not yet verified" instead of a bar, and no figure.
 */
export default function CpdTargetProgress({ totalHours, npStatus, npSpecificHours }: CpdTargetProgressProps) {
  const endorsed = isEndorsedNp(npStatus);
  const target = annualCpdHoursTarget(endorsed);

  if (target === null || target <= 0) {
    return <p className="record-unverified">{TARGET_NOT_VERIFIED}</p>;
  }

  const total = Number(totalHours);
  const pct = Math.max(0, Math.min(100, Math.round((total / target) * 100)));
  const general = verifiedValue(GENERAL_CPD_HOURS);
  const npAdditional = verifiedValue(NP_ADDITIONAL_CPD_HOURS);

  return (
    <div className="record-progress-wrap">
      <div
        className="record-progress"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={target}
        aria-valuenow={Math.min(total, target)}
        aria-label="CPD hours this registration year"
      >
        <div className="record-progress-bar" style={{ width: `${pct}%` }} />
      </div>
      <p className="record-note">
        {formatHours(total)} of {formatHours(target)} hours
      </p>
      {endorsed && npSpecificHours !== undefined && (
        <p className="record-note record-np-specific">
          NP-specific hours recorded:{' '}
          {npAdditional !== null ? (
            <>{formatHours(npSpecificHours)} of {formatHours(npAdditional)}</>
          ) : (
            <>{formatHours(npSpecificHours)}. {TARGET_NOT_VERIFIED}</>
          )}{' '}
          <span className="record-self">(self-classified)</span>
        </p>
      )}
      <p className="record-note record-target-note">
        Target from{' '}
        {GENERAL_CPD_HOURS.sourceUrl ? (
          <a href={GENERAL_CPD_HOURS.sourceUrl} {...linkProps}>NMBA CPD standard</a>
        ) : (
          'NMBA CPD standard'
        )}
        , verified {formatIsoDate(GENERAL_CPD_HOURS.verifiedOn ?? '')}.{' '}
        {npAdditional !== null ? (
          <>
            {NP_ADDITIONAL_CPD_HOURS.sourceUrl ? (
              <a href={NP_ADDITIONAL_CPD_HOURS.sourceUrl} {...linkProps}>Endorsed NPs</a>
            ) : (
              'Endorsed NPs'
            )}
            : {formatHours(general ?? 0)} hours plus {formatHours(npAdditional)} additional hours relating to
            prescribing and administering medicines, diagnostic investigations, consultation and referral.{' '}
          </>
        ) : (
          <>Endorsed NPs: additional hours. {TARGET_NOT_VERIFIED}.{' '}</>
        )}
        Part-year registrations are pro rata. Check the NMBA website for the current requirement.
      </p>
    </div>
  );
}
