'use client';

import { useActionState } from 'react';
// Internal paths; links to the right host when subdomains are on
import { SpaceLink as Link } from '@/components/HostLinks';
import {
  CASE_LEARNING_MAX,
  CASE_MIN_DATE,
  CASE_REFLECTION_MAX,
  CASE_SETTING_MAX,
  CASE_SUMMARY_MAX,
  CASE_TITLE_MAX,
  type CaseFormState,
  type CaseFormValues,
} from '@/lib/cases-shared';
import { NP_STANDARDS, NP_STANDARDS_SOURCE } from '@/lib/record-rules';
import CasePrivacyWarning from './CasePrivacyWarning';

interface CaseEntryFormProps {
  action: (prev: CaseFormState, formData: FormData) => Promise<CaseFormState>;
  initialValues: CaseFormValues;
  /** Latest allowed date (today in Australia/Sydney), YYYY-MM-DD. */
  maxDate: string;
  submitLabel: string;
  cancelHref: string;
}

type TextName = 'setting' | 'summary' | 'reflection' | 'learning';

export default function CaseEntryForm({ action, initialValues, maxDate, submitLabel, cancelHref }: CaseEntryFormProps) {
  const [state, formAction, pending] = useActionState(action, {
    values: initialValues,
    errors: {},
    message: null,
    attempt: 0,
  });
  const v = state.values;
  const e = state.errors;

  const describedBy = (name: keyof CaseFormValues, hint?: string) =>
    [e[name] ? `${name}-error` : null, hint].filter(Boolean).join(' ') || undefined;

  const textArea = (name: TextName, label: string, max: number, hint: string) => (
    <div className="record-field">
      <label htmlFor={name}>{label} <span className="record-optional">(optional)</span></label>
      <textarea
        id={name}
        name={name}
        rows={5}
        maxLength={max}
        defaultValue={v[name]}
        aria-invalid={e[name] ? true : undefined}
        aria-describedby={describedBy(name, `${name}-hint`)}
      />
      <p className="record-field-hint" id={`${name}-hint`}>{hint} Up to {max.toLocaleString('en-AU')} characters.</p>
      {e[name] && <p className="record-field-error" id={`${name}-error`}>{e[name]}</p>}
    </div>
  );

  return (
    // key: remount after each submit so fields show the values the server returned
    <form key={state.attempt} action={formAction} className="record-form" noValidate aria-describedby="case-privacy">
      <CasePrivacyWarning id="case-privacy" />

      {state.message && (
        <p className="record-alert record-alert--error" role="alert">{state.message}</p>
      )}

      <div className="record-field">
        <label htmlFor="title">Title</label>
        <input
          id="title"
          name="title"
          type="text"
          required
          maxLength={CASE_TITLE_MAX}
          defaultValue={v.title}
          aria-invalid={e.title ? true : undefined}
          aria-describedby={describedBy('title', 'title-hint')}
        />
        <p className="record-field-hint" id="title-hint">A short description of the learning, for example “Managing an acute asthma presentation”.</p>
        {e.title && <p className="record-field-error" id="title-error">{e.title}</p>}
      </div>

      <div className="record-field-row">
        <div className="record-field">
          <label htmlFor="entryDate">Date</label>
          <input
            id="entryDate"
            name="entryDate"
            type="date"
            required
            min={CASE_MIN_DATE}
            max={maxDate}
            defaultValue={v.entryDate}
            aria-invalid={e.entryDate ? true : undefined}
            aria-describedby={describedBy('entryDate', 'entryDate-hint')}
          />
          <p className="record-field-hint" id="entryDate-hint">When the learning happened.</p>
          {e.entryDate && <p className="record-field-error" id="entryDate-error">{e.entryDate}</p>}
        </div>

        <div className="record-field">
          <label htmlFor="setting">Setting <span className="record-optional">(optional)</span></label>
          <input
            id="setting"
            name="setting"
            type="text"
            maxLength={CASE_SETTING_MAX}
            defaultValue={v.setting}
            aria-invalid={e.setting ? true : undefined}
            aria-describedby={describedBy('setting', 'setting-hint')}
          />
          <p className="record-field-hint" id="setting-hint">For example, emergency department or rural clinic.</p>
          {e.setting && <p className="record-field-error" id="setting-error">{e.setting}</p>}
        </div>
      </div>

      {textArea('summary', 'Summary', CASE_SUMMARY_MAX, 'What happened, in general terms, without anything that could identify the patient.')}
      {textArea('reflection', 'Reflection', CASE_REFLECTION_MAX, 'What you thought, did and would do differently.')}
      {textArea('learning', 'Learning', CASE_LEARNING_MAX, 'What you learned and how it will change your practice.')}

      <fieldset
        className="record-field case-standards-field"
        aria-invalid={e.standards ? true : undefined}
        aria-describedby={describedBy('standards', 'standards-hint')}
      >
        <legend>NP standards for practice</legend>
        <p className="record-field-hint" id="standards-hint">
          Choose every standard this entry relates to, from the NMBA{' '}
          <a href={NP_STANDARDS_SOURCE.sourceUrl} target="_blank" rel="noopener noreferrer" className="record-link">
            Nurse practitioner standards for practice
          </a>.
        </p>
        {NP_STANDARDS.map(s => (
          <div key={s.key} className="record-check case-standard-option">
            <input
              id={`standard-${s.key}`}
              name="standards"
              type="checkbox"
              value={s.key}
              defaultChecked={v.standards.includes(s.key)}
            />
            <label htmlFor={`standard-${s.key}`}>
              <strong>{s.shortLabel}:</strong> {s.name}
            </label>
          </div>
        ))}
        {e.standards && <p className="record-field-error" id="standards-error">{e.standards}</p>}
      </fieldset>

      <div className="record-form-actions">
        <button type="submit" className="btn-record" disabled={pending}>
          {pending ? 'Saving…' : submitLabel}
        </button>
        <Link href={cancelHref} className="btn-record btn-record--secondary">Cancel</Link>
      </div>
    </form>
  );
}
