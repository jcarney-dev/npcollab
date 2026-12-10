import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { memberNpStatus, previewSpacesUser } from '@/lib/spaces-server';
import { isEndorsedNp, todayIso } from '@/lib/record-rules';
import { logCpdError } from '@/lib/cpd';
import CpdEntryForm from '@/components/record/CpdEntryForm';
import { createCpdEntry } from '../actions';

export const metadata: Metadata = { title: 'Add CPD entry | Record', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

export default async function NewCpdEntryPage() {
  const user = await previewSpacesUser();
  if (!user) notFound();

  let endorsed = false;
  try {
    endorsed = isEndorsedNp(await memberNpStatus(user.id));
  } catch (err) {
    await logCpdError('[record/cpd/new]', err);
  }

  const today = todayIso();
  return (
    <>
      <header className="record-head">
        <h1>Add CPD entry</h1>
        <p>Log a learning activity. Module quizzes you pass on NPCollab are added for you.</p>
      </header>
      <section className="record-card">
        <CpdEntryForm
          action={createCpdEntry}
          initialValues={{ title: '', activityType: '', activityDate: today, hours: '', provider: '', notes: '', npSpecific: false }}
          maxDate={today}
          submitLabel="Save entry"
          cancelHref="/record/cpd"
          showNpSpecific={endorsed}
        />
      </section>
    </>
  );
}
