// Internal paths; links to the right host when subdomains are on
import { SpaceLink as Link } from '@/components/HostLinks';
import type { CaseListEntry } from '@/lib/cases';
import { formatIsoDate } from '@/lib/cpd-shared';
import { npStandardLabel, npStandardShortLabel } from '@/lib/record-rules';
import CaseDeleteButton from './CaseDeleteButton';

// Every value is rendered as plain text; nothing here renders HTML.
export default function CaseEntryList({ entries }: { entries: CaseListEntry[] }) {
  return (
    <ul className="cpd-list">
      {entries.map(entry => (
        <li key={entry.id} className="cpd-item case-item">
          <div className="cpd-item-main">
            <div className="cpd-item-title">{entry.title}</div>
            <div className="cpd-item-meta">
              <span>{formatIsoDate(entry.entryDate)}</span>
              {entry.setting && (
                <>
                  <span aria-hidden="true"> · </span>
                  <span>{entry.setting}</span>
                </>
              )}
            </div>
            <ul className="case-standards" aria-label="Standards">
              {entry.standards.map(key => (
                <li key={key} className="cpd-badge case-badge" title={npStandardLabel(key)}>
                  {npStandardShortLabel(key)}
                </li>
              ))}
            </ul>
            {(entry.summary || entry.reflection || entry.learning) && (
              <details className="case-details">
                <summary>Show entry</summary>
                {entry.summary && (<><p className="case-details-label">Summary</p><p className="cpd-item-notes">{entry.summary}</p></>)}
                {entry.reflection && (<><p className="case-details-label">Reflection</p><p className="cpd-item-notes">{entry.reflection}</p></>)}
                {entry.learning && (<><p className="case-details-label">Learning</p><p className="cpd-item-notes">{entry.learning}</p></>)}
              </details>
            )}
          </div>
          <div className="cpd-item-actions">
            <Link
              href={`/record/cases/${entry.id}/edit`}
              className="btn-record btn-record--small btn-record--secondary"
              aria-label={`Edit ${entry.title}`}
            >
              Edit
            </Link>
            <CaseDeleteButton id={entry.id} label={entry.title} />
          </div>
        </li>
      ))}
    </ul>
  );
}
