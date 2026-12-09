'use client';

import { useFormStatus } from 'react-dom';
import { deleteCpdEntry } from '@/app/(main)/record/cpd/actions';

function SubmitButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn-record btn-record--small btn-record--danger" disabled={pending} aria-label={label}>
      {pending ? 'Deleting…' : 'Delete'}
    </button>
  );
}

export default function DeleteEntryButton({ id, year, title }: { id: string; year: number; title: string }) {
  const action = deleteCpdEntry.bind(null, id, String(year));
  return (
    <form
      action={action}
      onSubmit={e => {
        if (!window.confirm('Delete this CPD entry? This can’t be undone.')) e.preventDefault();
      }}
    >
      <SubmitButton label={`Delete ${title}`} />
    </form>
  );
}
