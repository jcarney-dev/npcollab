import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { previewSpacesUser } from '@/lib/spaces-server';
import { getManualEntry, logCpdError, type CpdListEntry } from '@/lib/cpd';
import { registrationYearOf, todayIso } from '@/lib/record-rules';
import CpdEntryForm from '@/components/record/CpdEntryForm';
import { updateCpdEntry } from '../../actions';

export const metadata: Metadata = { title: 'Edit CPD entry | Record', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

export default async function EditCpdEntryPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await previewSpacesUser();
  if (!user) notFound();

  const { id } = await params;
  let entry: CpdListEntry | null = null;
  try {
    // Only this member's manual entries: module entries can't be edited.
    entry = await getManualEntry(user.id, id);
  } catch (err) {
    await logCpdError('[record/cpd/edit]', err);
  }
  if (!entry) notFound();

  return (
    <>
      <header className="record-head">
        <h1>Edit CPD entry</h1>
        <p>Change the details of an activity you logged.</p>
      </header>
      <section className="record-card">
        <CpdEntryForm
          action={updateCpdEntry.bind(null, entry.id)}
          initialValues={{
            title:        entry.title,
            activityType: entry.activityType,
            activityDate: entry.activityDate,
            hours:        String(Number(entry.hours)),
            provider:     entry.provider ?? '',
            notes:        entry.notes ?? '',
          }}
          maxDate={todayIso()}
          submitLabel="Save changes"
          cancelHref={`/record/cpd?year=${registrationYearOf(entry.activityDate)}`}
        />
      </section>
    </>
  );
}
