'use client';

import { useActionState } from 'react';
// Internal paths; links to the right host when subdomains are on
import { SpaceLink as Link } from '@/components/HostLinks';
import {
  ACTIVITY_TYPES,
  HOURS_MAX,
  HOURS_MIN,
  NOTES_MAX,
  NP_SPECIFIC_LABEL,
  PATIENT_INFO_NOTICE,
  PROVIDER_MAX,
  TITLE_MAX,
  type CpdFormState,
  type CpdFormValues,
} from '@/lib/cpd-shared';

interface CpdEntryFormProps {
  action: (prev: CpdFormState, formData: FormData) => Promise<CpdFormState>;
  initialValues: CpdFormValues;
  /** Latest allowed date (today in Australia/Sydney), YYYY-MM-DD. */
  maxDate: string;
  submitLabel: string;
  cancelHref: string;
  /** Show the NP-specific checkbox (endorsed NPs only). */
  showNpSpecific?: boolean;
}

export default function CpdEntryForm({
  action,
  initialValues,
  maxDate,
  submitLabel,
  cancelHref,
  showNpSpecific = false,
}: CpdEntryFormProps) {
  const [state, formAction, pending] = useActionState(action, {
    values: initialValues,
    errors: {},
    message: null,
    attempt: 0,
  });
  const v = state.values;
  const e = state.errors;

  const describedBy = (name: Exclude<keyof CpdFormValues, 'npSpecific'>, hint?: string) =>
    [e[name] ? `${name}-error` : null, hint].filter(Boolean).join(' ') || undefined;

  return (
    // key: remount after each submit so fields show the values the server returned
    <form key={state.attempt} action={formAction} className="record-form" noValidate>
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
          maxLength={TITLE_MAX}
          defaultValue={v.title}
          aria-invalid={e.title ? true : undefined}
          aria-describedby={describedBy('title')}
        />
        {e.title && <p className="record-field-error" id="title-error">{e.title}</p>}
      </div>

      <div className="record-field-row">
        <div className="record-field">
          <label htmlFor="activityType">Activity type</label>
          <select
            id="activityType"
            name="activityType"
            required
            defaultValue={v.activityType}
            aria-invalid={e.activityType ? true : undefined}
            aria-describedby={describedBy('activityType')}
          >
            <option value="" disabled>Choose a type</option>
            {ACTIVITY_TYPES.map(t => (
              <option key={t.value} value={t.value}>{t.label}</option>
            ))}
          </select>
          {e.activityType && <p className="record-field-error" id="activityType-error">{e.activityType}</p>}
        </div>

        <div className="record-field">
          <label htmlFor="activityDate">Date</label>
          <input
            id="activityDate"
            name="activityDate"
            type="date"
            required
            max={maxDate}
            defaultValue={v.activityDate}
            aria-invalid={e.activityDate ? true : undefined}
            aria-describedby={describedBy('activityDate')}
          />
          {e.activityDate && <p className="record-field-error" id="activityDate-error">{e.activityDate}</p>}
        </div>
      </div>

      <div className="record-field-row">
        <div className="record-field">
          <label htmlFor="hours">Hours</label>
          <input
            id="hours"
            name="hours"
            type="number"
            inputMode="decimal"
            required
            min={HOURS_MIN}
            max={HOURS_MAX}
            step="0.01"
            defaultValue={v.hours}
            aria-invalid={e.hours ? true : undefined}
            aria-describedby={describedBy('hours', 'hours-hint')}
          />
          <p className="record-field-hint" id="hours-hint">For example, 1.5 for an hour and a half.</p>
          {e.hours && <p className="record-field-error" id="hours-error">{e.hours}</p>}
        </div>

        <div className="record-field">
          <label htmlFor="provider">Provider <span className="record-optional">(optional)</span></label>
          <input
            id="provider"
            name="provider"
            type="text"
            maxLength={PROVIDER_MAX}
            defaultValue={v.provider}
            aria-invalid={e.provider ? true : undefined}
            aria-describedby={describedBy('provider')}
          />
          {e.provider && <p className="record-field-error" id="provider-error">{e.provider}</p>}
        </div>
      </div>

      <div className="record-field">
        <label htmlFor="notes">Notes <span className="record-optional">(optional)</span></label>
        <textarea
          id="notes"
          name="notes"
          rows={4}
          maxLength={NOTES_MAX}
          defaultValue={v.notes}
          aria-invalid={e.notes ? true : undefined}
          aria-describedby={describedBy('notes', 'notes-notice')}
        />
        <p className="record-field-notice" id="notes-notice">{PATIENT_INFO_NOTICE}</p>
        {e.notes && <p className="record-field-error" id="notes-error">{e.notes}</p>}
      </div>

      {showNpSpecific && (
        <div className="record-field record-check">
          <input
            id="npSpecific"
            name="npSpecific"
            type="checkbox"
            defaultChecked={v.npSpecific}
            aria-describedby="npSpecific-hint"
          />
          <label htmlFor="npSpecific">{NP_SPECIFIC_LABEL}</label>
          <p className="record-field-hint" id="npSpecific-hint">Your own classification.</p>
        </div>
      )}

      <div className="record-form-actions">
        <button type="submit" className="btn-record" disabled={pending}>
          {pending ? 'Saving…' : submitLabel}
        </button>
        <Link href={cancelHref} className="btn-record btn-record--secondary">Cancel</Link>
      </div>
    </form>
  );
}
