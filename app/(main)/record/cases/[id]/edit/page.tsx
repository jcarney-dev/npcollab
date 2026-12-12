import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { previewSpacesUser } from '@/lib/spaces-server';
import { getCaseEntry, logCaseError, type CaseListEntry } from '@/lib/cases';
import { todayIso } from '@/lib/record-rules';
import CaseEntryForm from '@/components/record/CaseEntryForm';
import { updateCaseAction } from '../../actions';

export const metadata: Metadata = { title: 'Edit case log entry | Record', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

export default async function EditCaseEntryPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await previewSpacesUser();
  if (!user) notFound();

  const { id } = await params;
  let entry: CaseListEntry | null = null;
  try {
    // Only this member's own entries.
    entry = await getCaseEntry(user.id, id);
  } catch (err) {
    await logCaseError('[record/cases/edit]', err);
  }
  if (!entry) notFound();

  return (
    <>
      <header className="record-head">
        <h1>Edit case log entry</h1>
        <p>Change an entry in your reflective case log.</p>
      </header>
      <section className="record-card">
        <CaseEntryForm
          action={updateCaseAction.bind(null, entry.id)}
          initialValues={{
            entryDate:  entry.entryDate,
            title:      entry.title,
            setting:    entry.setting ?? '',
            summary:    entry.summary ?? '',
            reflection: entry.reflection ?? '',
            learning:   entry.learning ?? '',
            standards:  entry.standards,
          }}
          maxDate={todayIso()}
          submitLabel="Save changes"
          cancelHref="/record/cases"
        />
      </section>
    </>
  );
}
