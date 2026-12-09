import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { previewSpacesUser } from '@/lib/spaces-server';
import { todayIso } from '@/lib/record-rules';
import CpdEntryForm from '@/components/record/CpdEntryForm';
import { createCpdEntry } from '../actions';

export const metadata: Metadata = { title: 'Add CPD entry | Record', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

export default async function NewCpdEntryPage() {
  if (!(await previewSpacesUser())) notFound();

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
          initialValues={{ title: '', activityType: '', activityDate: today, hours: '', provider: '', notes: '' }}
          maxDate={today}
          submitLabel="Save entry"
          cancelHref="/record/cpd"
        />
      </section>
    </>
  );
}
