// Internal paths; links to the right host when subdomains are on
import { SpaceLink as Link } from '@/components/HostLinks';
import type { CpdListEntry } from '@/lib/cpd';
import { activityTypeLabel, formatHours, formatIsoDate } from '@/lib/cpd-shared';
import DeleteEntryButton from './DeleteEntryButton';

interface CpdEntryListProps {
  entries: CpdListEntry[];
  /** Show edit and delete. Needs the registration year to return to after a delete. */
  manageYear?: number;
  showNotes?: boolean;
}

// Every value is rendered as plain text; nothing here renders HTML.
export default function CpdEntryList({ entries, manageYear, showNotes = false }: CpdEntryListProps) {
  return (
    <ul className="cpd-list">
      {entries.map(entry => {
        const fromModule = entry.source === 'module';
        return (
          <li key={entry.id} className="cpd-item">
            <div className="cpd-item-main">
              <div className="cpd-item-title">{entry.title}</div>
              <div className="cpd-item-meta">
                <span>{formatIsoDate(entry.activityDate)}</span>
                <span aria-hidden="true"> · </span>
                <span>{activityTypeLabel(entry.activityType)}</span>
                {entry.provider && (
                  <>
                    <span aria-hidden="true"> · </span>
                    <span>{entry.provider}</span>
                  </>
                )}
                {fromModule && <span className="cpd-badge">NPCollab module</span>}
                {entry.npSpecific && <span className="cpd-badge">NP-specific</span>}
              </div>
              {showNotes && entry.notes && <p className="cpd-item-notes">{entry.notes}</p>}
            </div>
            <div className="cpd-item-hours">
              {formatHours(entry.hours)} <span className="cpd-item-hours-unit">{Number(entry.hours) === 1 ? 'hr' : 'hrs'}</span>
            </div>
            {manageYear !== undefined && (
              <div className="cpd-item-actions">
                {!fromModule && (
                  <Link
                    href={`/record/cpd/${entry.id}/edit`}
                    className="btn-record btn-record--small btn-record--secondary"
                    aria-label={`Edit ${entry.title}`}
                  >
                    Edit
                  </Link>
                )}
                <DeleteEntryButton id={entry.id} year={manageYear} title={entry.title} />
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
