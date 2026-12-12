import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { previewSpacesUser } from '@/lib/spaces-server';
import { todayIso } from '@/lib/record-rules';
import CaseEntryForm from '@/components/record/CaseEntryForm';
import { createCaseAction } from '../actions';

export const metadata: Metadata = { title: 'Add case log entry | Record', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

export default async function NewCaseEntryPage() {
  if (!(await previewSpacesUser())) notFound();

  const today = todayIso();
  return (
    <>
      <header className="record-head">
        <h1>Add case log entry</h1>
        <p>Reflect on something you learned from practice and map it to the NP standards.</p>
      </header>
      <section className="record-card">
        <CaseEntryForm
          action={createCaseAction}
          initialValues={{ entryDate: today, title: '', setting: '', summary: '', reflection: '', learning: '', standards: [] }}
          maxDate={today}
          submitLabel="Save entry"
          cancelHref="/record/cases"
        />
      </section>
    </>
  );
}
