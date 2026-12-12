// Email bodies for things visitors submit (courses, news, job listings,
// sponsorship enquiries). Pure builders that return { subject, html }, so the
// routes send them and the tests can render them without sending anything.
// Every submitted value goes through escapeHtml in the body and headerSafe in
// the subject.

import { escapeHtml as e, headerSafe } from './escape';

export interface BuiltEmail {
  subject: string;
  html: string;
}

// ── Course submission (to admin) ─────────────────────────────────────────────

export function courseSubmissionEmail(data: {
  courseName: string;
  providerName: string;
  courseType: string;
  dateLabel: string;
  location: string;
  cost?: string | null;
  cpdHours?: string | null;
  registrationUrl: string;
  submitterName?: string | null;
  submitterEmail?: string | null;
  siteUrl: string;
}): BuiltEmail {
  return {
    subject: headerSafe(`[NPCollab] New course submission: ${data.courseName}`),
    html: `
          <p>A new course has been submitted for review.</p>
          <table cellpadding="6" style="border-collapse:collapse;font-family:sans-serif;font-size:14px;">
            <tr><td><strong>Course</strong></td><td>${e(data.courseName)}</td></tr>
            <tr><td><strong>Provider</strong></td><td>${e(data.providerName)}</td></tr>
            <tr><td><strong>Type</strong></td><td>${e(data.courseType)}</td></tr>
            <tr><td><strong>Date</strong></td><td>${e(data.dateLabel)}</td></tr>
            <tr><td><strong>Location</strong></td><td>${e(data.location)}</td></tr>
            ${data.cost ? `<tr><td><strong>Cost</strong></td><td>${e(data.cost)}</td></tr>` : ''}
            ${data.cpdHours ? `<tr><td><strong>CPD Hours</strong></td><td>${e(data.cpdHours)}</td></tr>` : ''}
            <tr><td><strong>Registration</strong></td><td><a href="${e(data.registrationUrl)}">${e(data.registrationUrl)}</a></td></tr>
            ${data.submitterName ? `<tr><td><strong>Submitted by</strong></td><td>${e(data.submitterName)}${data.submitterEmail ? ` &lt;${e(data.submitterEmail)}&gt;` : ''}</td></tr>` : ''}
          </table>
          <p><a href="${e(data.siteUrl)}/admin">Review in admin panel →</a></p>
        `,
  };
}

// ── News submission (to admin) ───────────────────────────────────────────────

export function newsSubmissionEmail(data: {
  title: string;
  summary: string;
  type: string;
  url?: string | null;
  sourceName?: string | null;
  submitterName?: string | null;
  submitterEmail?: string | null;
  siteUrl: string;
}): BuiltEmail {
  return {
    subject: headerSafe(`New news submission — ${data.title}`),
    html: `
          <div style="font-family: system-ui, sans-serif; max-width: 600px; margin: 0 auto; padding: 32px 20px; color: #1A2B3C;">
            <div style="background: #0B1829; border-radius: 8px 8px 0 0; padding: 24px 32px; border-bottom: 3px solid #C9A84C;">
              <h1 style="margin: 0; color: #fff; font-size: 18px; font-weight: 700;">New news submission</h1>
            </div>
            <div style="background: #fff; border: 1px solid #DDE3EC; border-top: none; border-radius: 0 0 8px 8px; padding: 24px 32px;">
              <table style="width: 100%; border-collapse: collapse; font-size: 14px;">
                <tr><td style="padding: 6px 0; color: #4A6080; width: 140px;">Title</td><td style="padding: 6px 0; font-weight: 600;">${e(data.title)}</td></tr>
                <tr><td style="padding: 6px 0; color: #4A6080;">Type</td><td style="padding: 6px 0;">${e(data.type)}</td></tr>
                ${data.url ? `<tr><td style="padding: 6px 0; color: #4A6080;">URL</td><td style="padding: 6px 0;"><a href="${e(data.url)}">${e(data.url)}</a></td></tr>` : ''}
                ${data.sourceName ? `<tr><td style="padding: 6px 0; color: #4A6080;">Source</td><td style="padding: 6px 0;">${e(data.sourceName)}</td></tr>` : ''}
                <tr><td style="padding: 6px 0; color: #4A6080;">Submitted by</td><td style="padding: 6px 0;">${e(data.submitterName || '—')} (${e(data.submitterEmail || '—')})</td></tr>
              </table>
              <p style="margin-top: 8px; font-size: 14px; color: #1A2B3C;"><strong>Summary:</strong></p>
              <p style="font-size: 14px; color: #4A6080; line-height: 1.6;">${e(data.summary)}</p>
              <p style="margin-top: 24px;">
                <a href="${e(data.siteUrl)}/admin" style="background: #0B1829; color: #fff; padding: 10px 22px; border-radius: 6px; text-decoration: none; font-weight: 600; font-size: 13px;">Review in Admin →</a>
              </p>
            </div>
          </div>
        `,
  };
}

// ── Job listings ─────────────────────────────────────────────────────────────

interface JobFields {
  jobTitle: string;
  employerName: string;
  location: string;
  contactEmail: string;
}

/** To admin, when a paid listing comes in through Stripe. */
export function jobPaidAdminEmail(listing: JobFields, siteUrl: string): BuiltEmail {
  return {
    subject: headerSafe(`New job listing awaiting approval — ${listing.jobTitle}`),
    html: `
            <div style="font-family: system-ui, sans-serif; max-width: 600px; margin: 0 auto; padding: 32px 20px; color: #1A2B3C;">
              <div style="background: #0B1829; border-radius: 8px 8px 0 0; padding: 24px 32px; border-bottom: 3px solid #C9A84C;">
                <h1 style="margin: 0; color: #ffffff; font-size: 20px; font-weight: 700;">New job listing — payment received</h1>
              </div>
              <div style="background: #ffffff; border: 1px solid #DDE3EC; border-top: none; border-radius: 0 0 8px 8px; padding: 28px 32px;">
                <table style="width: 100%; border-collapse: collapse; font-size: 14px;">
                  <tr><td style="padding: 6px 0; color: #4A6080; width: 140px;">Job title</td><td style="padding: 6px 0; font-weight: 600;">${e(listing.jobTitle)}</td></tr>
                  <tr><td style="padding: 6px 0; color: #4A6080;">Employer</td><td style="padding: 6px 0;">${e(listing.employerName)}</td></tr>
                  <tr><td style="padding: 6px 0; color: #4A6080;">Location</td><td style="padding: 6px 0;">${e(listing.location)}</td></tr>
                  <tr><td style="padding: 6px 0; color: #4A6080;">Contact email</td><td style="padding: 6px 0;">${e(listing.contactEmail)}</td></tr>
                  <tr><td style="padding: 6px 0; color: #4A6080;">Payment</td><td style="padding: 6px 0; color: #2A7D4F; font-weight: 600;">$99.00 AUD received</td></tr>
                </table>
                <p style="margin-top: 24px;">
                  <a href="${e(siteUrl)}/admin" style="background: #0B1829; color: #ffffff; padding: 12px 24px; border-radius: 6px; text-decoration: none; font-weight: 600;">Review in Admin →</a>
                </p>
              </div>
            </div>
          `,
  };
}

/** To the employer, when an admin approves their listing. */
export function jobApprovedEmail(listing: JobFields, expiresAt: Date, siteUrl: string | undefined): BuiltEmail {
  return {
    subject: 'Your NPCollab job listing is live',
    html: `
            <div style="font-family: system-ui, sans-serif; max-width: 600px; margin: 0 auto; padding: 32px 20px; color: #1A2B3C;">
              <div style="background: #0B1829; border-radius: 8px 8px 0 0; padding: 24px 32px; border-bottom: 3px solid #C9A84C;">
                <h1 style="margin: 0; color: #ffffff; font-size: 20px; font-weight: 700;">Your job listing is now live</h1>
              </div>
              <div style="background: #ffffff; border: 1px solid #DDE3EC; border-top: none; border-radius: 0 0 8px 8px; padding: 28px 32px;">
                <p>Hi there,</p>
                <p>Your job listing <strong>${e(listing.jobTitle)}</strong> at <strong>${e(listing.employerName)}</strong> has been approved and is now live on NPCollab.</p>
                <p>Your listing will be active for 30 days, expiring on <strong>${e(expiresAt.toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric' }))}</strong>.</p>
                <p style="margin-top: 24px;">
                  <a href="${e(siteUrl)}/community/jobs" style="background: #0B1829; color: #ffffff; padding: 12px 24px; border-radius: 6px; text-decoration: none; font-weight: 600;">View the Job Board →</a>
                </p>
                <hr style="border: none; border-top: 1px solid #DDE3EC; margin: 24px 0;">
                <p style="font-size: 12px; color: #4A6080;">NPCollab — Free education for Australian Nurse Practitioners</p>
              </div>
            </div>
          `,
  };
}

/** To the employer, when an admin closes their paid listing. */
export function jobClosedEmail(listing: JobFields): BuiltEmail {
  return {
    subject: 'Your NPCollab job listing has been closed',
    html: `
              <div style="font-family: system-ui, sans-serif; max-width: 600px; margin: 0 auto; padding: 32px 20px; color: #1A2B3C;">
                <div style="background: #0B1829; border-radius: 8px 8px 0 0; padding: 24px 32px; border-bottom: 3px solid #C9A84C;">
                  <h1 style="margin: 0; color: #ffffff; font-size: 20px; font-weight: 700;">Job listing closed</h1>
                </div>
                <div style="background: #ffffff; border: 1px solid #DDE3EC; border-top: none; border-radius: 0 0 8px 8px; padding: 28px 32px;">
                  <p>Hi there,</p>
                  <p>Your job listing <strong>${e(listing.jobTitle)}</strong> at <strong>${e(listing.employerName)}</strong> has been closed by the NPCollab team and is no longer visible on the job board.</p>
                  <p>If you have any questions, please reply to this email.</p>
                  <hr style="border: none; border-top: 1px solid #DDE3EC; margin: 24px 0;">
                  <p style="font-size: 12px; color: #4A6080;">NPCollab — Free education for Australian Nurse Practitioners</p>
                </div>
              </div>
            `,
  };
}

// ── Sponsorship enquiry (to admin) ───────────────────────────────────────────

export function sponsorEnquiryEmail(data: {
  companyName: string;
  contactName: string;
  email: string;
  optionLabel: string;
  message: string;
  siteUrl: string;
}): BuiltEmail {
  return {
    subject: headerSafe(`New NPCollab sponsorship enquiry — ${data.companyName}`),
    html: `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"></head>
<body style="font-family: system-ui, sans-serif; color: #1A2B3C; max-width: 600px; margin: 0 auto; padding: 32px 20px;">
  <div style="background: #0B1829; border-radius: 8px 8px 0 0; padding: 24px 32px; border-bottom: 3px solid #C9A84C;">
    <h1 style="margin: 0; color: #ffffff; font-size: 20px; font-weight: 700;">NPCollab — Sponsorship Enquiry</h1>
  </div>
  <div style="background: #ffffff; border: 1px solid #DDE3EC; border-top: none; border-radius: 0 0 8px 8px; padding: 28px 32px;">
    <p style="margin: 0 0 20px; font-size: 15px;">A new sponsorship enquiry has been received:</p>
    <table style="width: 100%; border-collapse: collapse; font-size: 14px; margin-bottom: 24px;">
      <tr>
        <td style="padding: 8px 0; color: #4A6080; width: 120px; font-weight: 500; vertical-align: top;">Company</td>
        <td style="padding: 8px 0; font-weight: 600;">${e(data.companyName)}</td>
      </tr>
      <tr>
        <td style="padding: 8px 0; color: #4A6080; font-weight: 500; vertical-align: top;">Contact</td>
        <td style="padding: 8px 0;">${e(data.contactName)}</td>
      </tr>
      <tr>
        <td style="padding: 8px 0; color: #4A6080; font-weight: 500; vertical-align: top;">Email</td>
        <td style="padding: 8px 0;">${e(data.email)}</td>
      </tr>
      <tr>
        <td style="padding: 8px 0; color: #4A6080; font-weight: 500; vertical-align: top;">Option</td>
        <td style="padding: 8px 0; font-weight: 600; color: #C9A84C;">${e(data.optionLabel)}</td>
      </tr>
      <tr>
        <td style="padding: 8px 0; color: #4A6080; font-weight: 500; vertical-align: top;">Message</td>
        <td style="padding: 8px 0; line-height: 1.5;">${e(data.message)}</td>
      </tr>
    </table>
    <a href="${e(data.siteUrl)}/admin" style="display: inline-block; background: #C9A84C; color: #0B1829; text-decoration: none; font-weight: 600; font-size: 14px; padding: 10px 24px; border-radius: 6px;">
      Manage in admin panel →
    </a>
    <p style="margin: 24px 0 0; font-size: 12px; color: #4A6080;">
      This notification was sent from NPCollab. The enquiry has been saved to the database.
    </p>
  </div>
</body>
</html>`,
  };
}
