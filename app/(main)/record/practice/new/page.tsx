import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { previewSpacesUser } from '@/lib/spaces-server';
import { todayIso } from '@/lib/record-rules';
import PracticeEntryForm from '@/components/record/PracticeEntryForm';
import { createPracticeAction } from '../actions';

export const metadata: Metadata = { title: 'Add practice entry | Record', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

export default async function NewPracticeEntryPage() {
  if (!(await previewSpacesUser())) notFound();

  const today = todayIso();
  return (
    <>
      <header className="record-head">
        <h1>Add practice entry</h1>
        <p>Log a period of practice and the total hours you worked in it.</p>
      </header>
      <section className="record-card">
        <PracticeEntryForm
          action={createPracticeAction}
          initialValues={{ workplace: '', role: '', periodStart: '', periodEnd: today, hours: '', category: '', notes: '' }}
          maxDate={today}
          submitLabel="Save entry"
          cancelHref="/record/practice"
        />
      </section>
    </>
  );
}
