'use client';

import { useFormStatus } from 'react-dom';
import { deletePracticeAction } from '@/app/(main)/record/practice/actions';

function SubmitButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn-record btn-record--small btn-record--danger" disabled={pending} aria-label={label}>
      {pending ? 'Deleting…' : 'Delete'}
    </button>
  );
}

export default function PracticeDeleteButton({ id, label }: { id: string; label: string }) {
  const action = deletePracticeAction.bind(null, id);
  return (
    <form
      action={action}
      onSubmit={e => {
        if (!window.confirm('Delete this practice entry? This can’t be undone.')) e.preventDefault();
      }}
    >
      <SubmitButton label={`Delete ${label}`} />
    </form>
  );
}
