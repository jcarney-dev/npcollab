import type { Metadata } from 'next';
// Internal paths; links to the right host when subdomains are on
import { SpaceLink as Link } from '@/components/HostLinks';
import { notFound } from 'next/navigation';
import { previewSpacesUser } from '@/lib/spaces-server';
import { cvProfile, logCvError, type CvProfile } from '@/lib/cv';
import { CV_FOOTER, CV_SECTIONS } from '@/lib/cv-shared';
import { totalHoursForYear } from '@/lib/cpd';
import { formatHours } from '@/lib/cpd-shared';
import { listPracticeEntries } from '@/lib/practice';
import { listCaseEntries } from '@/lib/cases';
import { NP_STATUSES } from '@/lib/np-status';
import { currentRegistrationYear, registrationYearLabel } from '@/lib/record-rules';

export const metadata: Metadata = { title: 'CV | Record', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

export default async function RecordCvPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const user = await previewSpacesUser();
  if (!user) notFound();

  const params = await searchParams;
  const year = currentRegistrationYear();

  let profile: CvProfile | null = null;
  let practiceCount = 0;
  let cpdThis = '0';
  let cpdPrev = '0';
  let caseCount = 0;
  let loadFailed = false;
  try {
    const [p, practice, thisYear, prevYear, cases] = await Promise.all([
      cvProfile(user.id),
      listPracticeEntries(user.id),
      totalHoursForYear(user.id, year),
      totalHoursForYear(user.id, year - 1),
      listCaseEntries(user.id),
    ]);
    profile = p;
    practiceCount = practice.length;
    cpdThis = thisYear;
    cpdPrev = prevYear;
    caseCount = cases.length;
  } catch (err) {
    loadFailed = true;
    await logCvError('[record/cv]', err);
  }

  const statusLabel = profile?.npStatus ? NP_STATUSES.find(s => s.value === profile.npStatus)?.label : null;
  const summaries: Record<(typeof CV_SECTIONS)[number]['key'], string> = {
    profile: profile
      ? [
          profile.name,
          statusLabel ? `${statusLabel} (self-declared)` : 'registration status not set',
          profile.specialtyArea ?? 'specialty not set',
          profile.employer ?? 'employer not set',
        ].join(' · ')
      : '',
    practice: `${practiceCount} ${practiceCount === 1 ? 'entry' : 'entries'}`,
    cpd: `${registrationYearLabel(year)}: ${formatHours(cpdThis)} hours · ${registrationYearLabel(year - 1)}: ${formatHours(cpdPrev)} hours`,
    cases: `${caseCount} ${caseCount === 1 ? 'entry' : 'entries'}`,
  };

  return (
    <>
      <header className="record-head">
        <h1>CV</h1>
        <p>
          Build a PDF from what is already in your Record. Choose the sections to include. Nothing new
          is saved.
        </p>
      </header>

      {params.error === 'none' && (
        <p className="record-alert record-alert--error" role="alert">Choose at least one section to include.</p>
      )}
      {loadFailed && (
        <p className="record-alert record-alert--error" role="alert">
          Your record couldn’t be loaded. Please refresh the page.
        </p>
      )}

      <section className="record-card" aria-labelledby="cv-sections-heading">
        <h2 id="cv-sections-heading" className="record-card-title">Sections</h2>
        <form method="GET" action="/api/record/cv/pdf" className="record-form cv-form">
          <fieldset className="cv-sections">
            <legend className="visually-hidden">Sections to include</legend>
            {CV_SECTIONS.map(s => (
              <div key={s.key} className="record-field record-check">
                <input id={`cv-${s.key}`} name={s.key} type="checkbox" value="1" defaultChecked />
                <label htmlFor={`cv-${s.key}`}>{s.label}</label>
                <p className="record-field-hint">
                  {s.hint}
                  {summaries[s.key] && <><br /><span className="cv-summary">{summaries[s.key]}</span></>}
                </p>
              </div>
            ))}
            <div className="record-field record-check cv-sub-option">
              <input id="cv-caseText" name="caseText" type="checkbox" value="1" />
              <label htmlFor="cv-caseText">Include the full text of case log entries</label>
              <p className="record-field-hint">
                Adds each entry’s summary, reflection and learning. Leave this off unless the reader needs them.
              </p>
            </div>
          </fieldset>

          <div className="record-form-actions">
            <button type="submit" className="btn-record">Download CV (PDF)</button>
            <Link href="/profile/edit" className="btn-record btn-record--secondary">Edit profile details</Link>
          </div>
        </form>
      </section>

      <p className="record-note">
        Every page of the PDF says: “{CV_FOOTER}”. Registration status is shown as self-declared;
        readers should check registration and endorsement on the Ahpra register.
      </p>
    </>
  );
}
