'use client';

import { useActionState } from 'react';
// Internal paths; links to the right host when subdomains are on
import { SpaceLink as Link } from '@/components/HostLinks';
import { PATIENT_INFO_NOTICE } from '@/lib/cpd-shared';
import {
  PRACTICE_CATEGORIES,
  PRACTICE_HOURS_MAX,
  PRACTICE_HOURS_MIN,
  PRACTICE_MIN_DATE,
  PRACTICE_NOTES_MAX,
  ROLE_MAX,
  WORKPLACE_MAX,
  type PracticeFormState,
  type PracticeFormValues,
} from '@/lib/practice-shared';

interface PracticeEntryFormProps {
  action: (prev: PracticeFormState, formData: FormData) => Promise<PracticeFormState>;
  initialValues: PracticeFormValues;
  /** Latest allowed date (today in Australia/Sydney), YYYY-MM-DD. */
  maxDate: string;
  submitLabel: string;
  cancelHref: string;
}

export default function PracticeEntryForm({ action, initialValues, maxDate, submitLabel, cancelHref }: PracticeEntryFormProps) {
  const [state, formAction, pending] = useActionState(action, {
    values: initialValues,
    errors: {},
    message: null,
    attempt: 0,
  });
  const v = state.values;
  const e = state.errors;

  const describedBy = (name: keyof PracticeFormValues, hint?: string) =>
    [e[name] ? `${name}-error` : null, hint].filter(Boolean).join(' ') || undefined;

  return (
    // key: remount after each submit so fields show the values the server returned
    <form key={state.attempt} action={formAction} className="record-form" noValidate>
      {state.message && (
        <p className="record-alert record-alert--error" role="alert">{state.message}</p>
      )}

      <div className="record-field-row">
        <div className="record-field">
          <label htmlFor="workplace">Workplace</label>
          <input
            id="workplace"
            name="workplace"
            type="text"
            required
            maxLength={WORKPLACE_MAX}
            defaultValue={v.workplace}
            aria-invalid={e.workplace ? true : undefined}
            aria-describedby={describedBy('workplace')}
          />
          {e.workplace && <p className="record-field-error" id="workplace-error">{e.workplace}</p>}
        </div>

        <div className="record-field">
          <label htmlFor="role">Role</label>
          <input
            id="role"
            name="role"
            type="text"
            required
            maxLength={ROLE_MAX}
            defaultValue={v.role}
            aria-invalid={e.role ? true : undefined}
            aria-describedby={describedBy('role')}
          />
          {e.role && <p className="record-field-error" id="role-error">{e.role}</p>}
        </div>
      </div>

      <div className="record-field-row">
        <div className="record-field">
          <label htmlFor="periodStart">Period start</label>
          <input
            id="periodStart"
            name="periodStart"
            type="date"
            required
            min={PRACTICE_MIN_DATE}
            max={maxDate}
            defaultValue={v.periodStart}
            aria-invalid={e.periodStart ? true : undefined}
            aria-describedby={describedBy('periodStart')}
          />
          {e.periodStart && <p className="record-field-error" id="periodStart-error">{e.periodStart}</p>}
        </div>

        <div className="record-field">
          <label htmlFor="periodEnd">Period end</label>
          <input
            id="periodEnd"
            name="periodEnd"
            type="date"
            required
            min={PRACTICE_MIN_DATE}
            max={maxDate}
            defaultValue={v.periodEnd}
            aria-invalid={e.periodEnd ? true : undefined}
            aria-describedby={describedBy('periodEnd')}
          />
          {e.periodEnd && <p className="record-field-error" id="periodEnd-error">{e.periodEnd}</p>}
        </div>
      </div>

      <div className="record-field-row">
        <div className="record-field">
          <label htmlFor="hours">Total hours worked in this period</label>
          <input
            id="hours"
            name="hours"
            type="number"
            inputMode="decimal"
            required
            min={PRACTICE_HOURS_MIN}
            max={PRACTICE_HOURS_MAX}
            step="0.1"
            defaultValue={v.hours}
            aria-invalid={e.hours ? true : undefined}
            aria-describedby={describedBy('hours', 'hours-hint')}
          />
          <p className="record-field-hint" id="hours-hint">Up to one decimal place, for example 1520.5.</p>
          {e.hours && <p className="record-field-error" id="hours-error">{e.hours}</p>}
        </div>

        <div className="record-field">
          <label htmlFor="category">Category</label>
          <select
            id="category"
            name="category"
            required
            defaultValue={v.category}
            aria-invalid={e.category ? true : undefined}
            aria-describedby={describedBy('category')}
          >
            <option value="" disabled>Choose a category</option>
            {PRACTICE_CATEGORIES.map(c => (
              <option key={c.value} value={c.value}>{c.label}</option>
            ))}
          </select>
          {e.category && <p className="record-field-error" id="category-error">{e.category}</p>}
        </div>
      </div>

      <div className="record-field">
        <label htmlFor="notes">Notes <span className="record-optional">(optional)</span></label>
        <textarea
          id="notes"
          name="notes"
          rows={4}
          maxLength={PRACTICE_NOTES_MAX}
          defaultValue={v.notes}
          aria-invalid={e.notes ? true : undefined}
          aria-describedby={describedBy('notes', 'notes-notice')}
        />
        <p className="record-field-notice" id="notes-notice">{PATIENT_INFO_NOTICE}</p>
        {e.notes && <p className="record-field-error" id="notes-error">{e.notes}</p>}
      </div>

      <div className="record-form-actions">
        <button type="submit" className="btn-record" disabled={pending}>
          {pending ? 'Saving…' : submitLabel}
        </button>
        <Link href={cancelHref} className="btn-record btn-record--secondary">Cancel</Link>
      </div>
    </form>
  );
}
