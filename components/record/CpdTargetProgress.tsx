import { ANNUAL_CPD_HOURS_TARGET, TARGET_NOT_VERIFIED, verifiedValue } from '@/lib/record-rules';
import { formatHours } from '@/lib/cpd-shared';

/**
 * Hours against the annual CPD target. While the target is unverified (see
 * lib/record-rules.ts) it shows a note instead of a bar, and no figure.
 */
export default function CpdTargetProgress({ totalHours }: { totalHours: string }) {
  const target = verifiedValue(ANNUAL_CPD_HOURS_TARGET);

  if (target === null || target <= 0) {
    return <p className="record-unverified">{TARGET_NOT_VERIFIED}</p>;
  }

  const total = Number(totalHours);
  const pct = Math.max(0, Math.min(100, Math.round((total / target) * 100)));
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
        {ANNUAL_CPD_HOURS_TARGET.sourceUrl && (
          <>
            {' · '}
            <a href={ANNUAL_CPD_HOURS_TARGET.sourceUrl} target="_blank" rel="noopener noreferrer">Source</a>
          </>
        )}
      </p>
    </div>
  );
}
