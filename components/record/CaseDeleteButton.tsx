'use client';

import { useFormStatus } from 'react-dom';
import { deleteCaseAction } from '@/app/(main)/record/cases/actions';

function SubmitButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn-record btn-record--small btn-record--danger" disabled={pending} aria-label={label}>
      {pending ? 'Deleting…' : 'Delete'}
    </button>
  );
}

export default function CaseDeleteButton({ id, label }: { id: string; label: string }) {
  const action = deleteCaseAction.bind(null, id);
  return (
    <form
      action={action}
      onSubmit={e => {
        if (!window.confirm('Delete this case log entry? This can’t be undone.')) e.preventDefault();
      }}
    >
      <SubmitButton label={`Delete ${label}`} />
    </form>
  );
}
