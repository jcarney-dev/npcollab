import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { previewSpacesUser } from '@/lib/spaces-server';
import { getPracticeEntry, logPracticeError, type PracticeListEntry } from '@/lib/practice';
import { todayIso } from '@/lib/record-rules';
import PracticeEntryForm from '@/components/record/PracticeEntryForm';
import { updatePracticeAction } from '../../actions';

export const metadata: Metadata = { title: 'Edit practice entry | Record', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

export default async function EditPracticeEntryPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await previewSpacesUser();
  if (!user) notFound();

  const { id } = await params;
  let entry: PracticeListEntry | null = null;
  try {
    // Only this member's own entries.
    entry = await getPracticeEntry(user.id, id);
  } catch (err) {
    await logPracticeError('[record/practice/edit]', err);
  }
  if (!entry) notFound();

  return (
    <>
      <header className="record-head">
        <h1>Edit practice entry</h1>
        <p>Change the details of a period of practice you logged.</p>
      </header>
      <section className="record-card">
        <PracticeEntryForm
          action={updatePracticeAction.bind(null, entry.id)}
          initialValues={{
            workplace:   entry.workplace,
            role:        entry.role,
            periodStart: entry.periodStart,
            periodEnd:   entry.periodEnd,
            hours:       String(Number(entry.hours)),
            category:    entry.category,
            notes:       entry.notes ?? '',
          }}
          maxDate={todayIso()}
          submitLabel="Save changes"
          cancelHref="/record/practice"
        />
      </section>
    </>
  );
}
