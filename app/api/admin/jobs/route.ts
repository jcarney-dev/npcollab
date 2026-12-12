import { db } from '@/lib/db';
import { jobListings } from '@/lib/schema';
import { desc, eq, inArray } from 'drizzle-orm';
import { NextRequest } from 'next/server';
import { Resend } from 'resend';
import { requireAdmin } from '@/lib/session';
import { checkWebUrl } from '@/lib/safe-url';
import { jobApprovedEmail, jobClosedEmail } from '@/lib/submission-emails';
import { isSingleEmailAddress } from '@/lib/escape';


const FROM = process.env.RESEND_FROM_EMAIL || 'noreply@contact.npcollab.com.au';

// GET — all job listings
export async function GET(req: NextRequest) {
  if (!await requireAdmin(req)) return Response.json({ error: 'Unauthorised' }, { status: 401 });
  const rows = await db.select().from(jobListings).orderBy(desc(jobListings.createdAt));
  return Response.json(rows);
}

// POST — manual admin entry OR bulk CSV import
export async function POST(req: NextRequest) {
  if (!await requireAdmin(req)) return Response.json({ error: 'Unauthorised' }, { status: 401 });

  const body = await req.json();

  // Bulk CSV import: { action: 'bulk-import', rows: [...] }
  if (body.action === 'bulk-import') {
    const rows: Record<string, string>[] = body.rows ?? [];
    if (!Array.isArray(rows) || rows.length === 0) {
      return Response.json({ error: 'No rows provided.' }, { status: 400 });
    }
    const created = [];
    const errors = [];
    for (const row of rows) {
      const { job_title, employer_name, location, description, application_url, employment_type, specialty, salary_range, source } = row;
      if (!job_title?.trim() || !employer_name?.trim() || !location?.trim() || !description?.trim() || !application_url?.trim()) {
        errors.push({ row, error: 'Missing required fields' });
        continue;
      }
      const appUrl = checkWebUrl(application_url, 'application_url');
      if (!appUrl.ok) {
        errors.push({ row, error: appUrl.error });
        continue;
      }
      try {
        const [listing] = await db.insert(jobListings).values({
          jobTitle: job_title.trim(),
          employerName: employer_name.trim(),
          contactEmail: '',
          location: location.trim(),
          employmentType: employment_type?.trim() || 'Full-time',
          specialty: specialty?.trim() || source?.trim() || '',
          description: description.trim(),
          salaryRange: salary_range?.trim() || null,
          applicationUrl: appUrl.url,
          status: 'draft',
          paymentStatus: 'imported',
        }).returning();
        created.push(listing);
      } catch (err) {
        errors.push({ row, error: String(err) });
      }
    }
    return Response.json({ created: created.length, errors: errors.length, listings: created, errorDetails: errors });
  }

  // Manual single entry
  const { employerName, contactEmail, jobTitle, location, employmentType, specialty, description, salaryRange, applicationUrl, expiresAt } = body;
  if (!employerName?.trim() || !jobTitle?.trim() || !location?.trim() || !description?.trim() || !applicationUrl?.trim()) {
    return Response.json({ error: 'Required fields missing.' }, { status: 400 });
  }
  const appUrl = checkWebUrl(applicationUrl, 'Application URL');
  if (!appUrl.ok) return Response.json({ error: appUrl.error }, { status: 400 });
  const now = new Date();
  const [listing] = await db.insert(jobListings).values({
    employerName: employerName.trim(),
    contactEmail: contactEmail?.trim() || '',
    jobTitle: jobTitle.trim(),
    location: location.trim(),
    employmentType: employmentType || 'Full-time',
    specialty: specialty?.trim() || '',
    description: description.trim(),
    salaryRange: salaryRange?.trim() || null,
    applicationUrl: appUrl.url,
    status: 'approved',
    paymentStatus: 'manual',
    postedAt: now,
    expiresAt: expiresAt ? new Date(expiresAt) : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
  }).returning();
  return Response.json(listing);
}

// PUT — approve, reject, bulk-approve, close, reopen, extend, or generic update
export async function PUT(req: NextRequest) {
  if (!await requireAdmin(req)) return Response.json({ error: 'Unauthorised' }, { status: 401 });

  const body = await req.json();
  const { action } = body;

  // Bulk approve all imported drafts
  if (action === 'bulk-approve') {
    const ids: string[] = body.ids ?? [];
    if (ids.length === 0) return Response.json({ updated: 0, listings: [] });
    const now = new Date();
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    const updated = await db
      .update(jobListings)
      .set({ status: 'approved', postedAt: now, expiresAt })
      .where(inArray(jobListings.id, ids))
      .returning();
    return Response.json({ updated: updated.length, listings: updated });
  }

  const { id, ...fields } = body;
  if (!id) return Response.json({ error: 'ID is required.' }, { status: 400 });

  if (action === 'approve') {
    const now = new Date();
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    const [listing] = await db
      .update(jobListings)
      .set({ status: 'approved', postedAt: now, expiresAt })
      .where(eq(jobListings.id, id))
      .returning();

    const resendKey = process.env.RESEND_API_KEY;
    // Older rows may hold an address that was never checked: skip, don't send.
    if (resendKey && isSingleEmailAddress(listing.contactEmail)) {
      try {
        const resend = new Resend(resendKey);
        const email = jobApprovedEmail(listing, expiresAt, process.env.NEXT_PUBLIC_SITE_URL);
        await resend.emails.send({
          from: FROM,
          to: listing.contactEmail,
          subject: email.subject,
          html: email.html,
        });
      } catch (err) {
        console.error('Failed to send approval email:', err);
      }
    }
    return Response.json(listing);
  }

  if (action === 'reject') {
    const [listing] = await db
      .update(jobListings)
      .set({ status: 'rejected' })
      .where(eq(jobListings.id, id))
      .returning();
    return Response.json(listing);
  }

  if (action === 'close') {
    const [listing] = await db
      .update(jobListings)
      .set({ status: 'closed' })
      .where(eq(jobListings.id, id))
      .returning();

    // Email employer if they paid
    if (listing.paymentStatus === 'paid' && isSingleEmailAddress(listing.contactEmail)) {
      const resendKey = process.env.RESEND_API_KEY;
      if (resendKey) {
        try {
          const resend = new Resend(resendKey);
          const email = jobClosedEmail(listing);
          await resend.emails.send({
            from: FROM,
            to: listing.contactEmail,
            subject: email.subject,
            html: email.html,
          });
        } catch (err) {
          console.error('Failed to send close notification:', err);
        }
      }
    }
    return Response.json(listing);
  }

  if (action === 'reopen') {
    const [listing] = await db
      .update(jobListings)
      .set({ status: 'approved' })
      .where(eq(jobListings.id, id))
      .returning();
    return Response.json(listing);
  }

  if (action === 'extend') {
    // Get current listing first to base extension on current expiresAt
    const [current] = await db.select().from(jobListings).where(eq(jobListings.id, id));
    if (!current) return Response.json({ error: 'Listing not found.' }, { status: 404 });
    const base = current.expiresAt && current.expiresAt > new Date() ? current.expiresAt : new Date();
    const newExpiry = new Date(base.getTime() + 30 * 24 * 60 * 60 * 1000);
    // If listing was expired, set back to approved
    const newStatus = current.status === 'approved' || current.status === 'closed' ? 'approved' : current.status;
    const [listing] = await db
      .update(jobListings)
      .set({ expiresAt: newExpiry, status: newStatus })
      .where(eq(jobListings.id, id))
      .returning();
    return Response.json(listing);
  }

  // Generic field update (edit)
  const updateData: Record<string, unknown> = {};
  if (fields.applicationUrl !== undefined) {
    const appUrl = checkWebUrl(fields.applicationUrl, 'Application URL');
    if (!appUrl.ok) return Response.json({ error: appUrl.error }, { status: 400 });
    fields.applicationUrl = appUrl.url;
  }
  const editableFields = ['jobTitle','employerName','contactEmail','location','employmentType','specialty','description','salaryRange','applicationUrl','status','expiresAt','postedAt'];
  for (const f of editableFields) {
    if (fields[f] !== undefined) {
      if (f === 'expiresAt' || f === 'postedAt') {
        updateData[f] = fields[f] ? new Date(fields[f]) : null;
      } else {
        updateData[f] = fields[f];
      }
    }
  }
  const [listing] = await db.update(jobListings).set(updateData).where(eq(jobListings.id, id)).returning();
  return Response.json(listing);
}

// DELETE — remove a listing
export async function DELETE(req: NextRequest) {
  if (!await requireAdmin(req)) return Response.json({ error: 'Unauthorised' }, { status: 401 });
  const body = await req.json();
  const { id } = body;
  if (!id) return Response.json({ error: 'ID is required.' }, { status: 400 });
  await db.delete(jobListings).where(eq(jobListings.id, id));
  return Response.json({ ok: true });
}
