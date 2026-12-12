import { CASE_PRIVACY_NAMES_NOTE, CASE_PRIVACY_WARNING } from '@/lib/cases-shared';

// Shown above the case form and the case list. Plain text only.
export default function CasePrivacyWarning({ id }: { id?: string }) {
  return (
    <div className="record-privacy" role="note" id={id}>
      <p className="record-privacy-title">No patient information</p>
      <p>{CASE_PRIVACY_WARNING}</p>
      <p className="record-privacy-note">{CASE_PRIVACY_NAMES_NOTE}</p>
    </div>
  );
}
