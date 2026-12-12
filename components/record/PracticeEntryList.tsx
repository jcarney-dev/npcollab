// Internal paths; links to the right host when subdomains are on
import { SpaceLink as Link } from '@/components/HostLinks';
import type { PracticeListEntry } from '@/lib/practice';
import { formatIsoDate } from '@/lib/cpd-shared';
import { formatPracticeHours, practiceCategoryLabel } from '@/lib/practice-shared';
import PracticeDeleteButton from './PracticeDeleteButton';

// Every value is rendered as plain text; nothing here renders HTML.
export default function PracticeEntryList({ entries }: { entries: PracticeListEntry[] }) {
  return (
    <ul className="cpd-list">
      {entries.map(entry => {
        const label = `${entry.role}, ${entry.workplace}`;
        return (
          <li key={entry.id} className="cpd-item">
            <div className="cpd-item-main">
              <div className="cpd-item-title">{entry.workplace}</div>
              <div className="cpd-item-meta">
                <span>{entry.role}</span>
                <span aria-hidden="true"> · </span>
                <span>{formatIsoDate(entry.periodStart)} to {formatIsoDate(entry.periodEnd)}</span>
                <span className={`cpd-badge${entry.category === 'advanced' ? ' cpd-badge--strong' : ''}`}>
                  {practiceCategoryLabel(entry.category)}
                </span>
              </div>
              {entry.notes && <p className="cpd-item-notes">{entry.notes}</p>}
            </div>
            <div className="cpd-item-hours">
              {formatPracticeHours(entry.hours)} <span className="cpd-item-hours-unit">{Number(entry.hours) === 1 ? 'hr' : 'hrs'}</span>
            </div>
            <div className="cpd-item-actions">
              <Link
                href={`/record/practice/${entry.id}/edit`}
                className="btn-record btn-record--small btn-record--secondary"
                aria-label={`Edit ${label}`}
              >
                Edit
              </Link>
              <PracticeDeleteButton id={entry.id} label={label} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
