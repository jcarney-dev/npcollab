'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { spaceHref } from '@/lib/hosts-server';
import { memberNpStatus, previewSpacesUser } from '@/lib/spaces-server';
import {
  createManualEntry,
  deleteEntry,
  logCpdError,
  updateManualEntry,
  validateCpdForm,
} from '@/lib/cpd';
import type { CpdFormState } from '@/lib/cpd-shared';
import { isEndorsedNp, parseRegistrationYear, registrationYearOf } from '@/lib/record-rules';

// Each action checks access itself: Record is admin preview only, and the
// user id always comes from the session, never from the form.

const NO_ACCESS = 'You don’t have access to this page.';

export async function createCpdEntry(prev: CpdFormState, formData: FormData): Promise<CpdFormState> {
  const user = await previewSpacesUser();
  if (!user) return { ...prev, message: NO_ACCESS, attempt: prev.attempt + 1 };

  const result = validateCpdForm(formData);
  if (!result.ok) {
    return { values: result.values, errors: result.errors, message: 'Check the fields marked below.', attempt: prev.attempt + 1 };
  }

  try {
    // The NP-specific box is only shown to, and only read for, endorsed NPs.
    const endorsed = isEndorsedNp(await memberNpStatus(user.id));
    await createManualEntry(user.id, result.input, endorsed && result.input.npSpecific);
  } catch (err) {
    await logCpdError('[record/cpd/create]', err);
    return { values: result.values, errors: {}, message: 'The entry couldn’t be saved. Please try again.', attempt: prev.attempt + 1 };
  }

  revalidatePath('/record', 'layout');
  redirect(await spaceHref(`/record/cpd?year=${registrationYearOf(result.input.activityDate)}&saved=1`));
}

export async function updateCpdEntry(id: string, prev: CpdFormState, formData: FormData): Promise<CpdFormState> {
  const user = await previewSpacesUser();
  if (!user) return { ...prev, message: NO_ACCESS, attempt: prev.attempt + 1 };

  const result = validateCpdForm(formData);
  if (!result.ok) {
    return { values: result.values, errors: result.errors, message: 'Check the fields marked below.', attempt: prev.attempt + 1 };
  }

  let updated = false;
  try {
    const endorsed = isEndorsedNp(await memberNpStatus(user.id));
    updated = await updateManualEntry(user.id, id, result.input, endorsed ? result.input.npSpecific : undefined);
  } catch (err) {
    await logCpdError('[record/cpd/update]', err);
    return { values: result.values, errors: {}, message: 'The entry couldn’t be saved. Please try again.', attempt: prev.attempt + 1 };
  }
  if (!updated) {
    return { values: result.values, errors: {}, message: 'This entry can’t be edited. It may have been deleted.', attempt: prev.attempt + 1 };
  }

  revalidatePath('/record', 'layout');
  redirect(await spaceHref(`/record/cpd?year=${registrationYearOf(result.input.activityDate)}&saved=1`));
}

export async function deleteCpdEntry(id: string, year: string): Promise<void> {
  const user = await previewSpacesUser();
  if (!user) redirect(await spaceHref('/record/cpd'));

  const back = parseRegistrationYear(year);
  const yearParam = back ? `year=${back}&` : '';
  let deleted = false;
  try {
    deleted = await deleteEntry(user.id, id);
  } catch (err) {
    await logCpdError('[record/cpd/delete]', err);
    redirect(await spaceHref(`/record/cpd?${yearParam}error=delete`));
  }

  revalidatePath('/record', 'layout');
  redirect(await spaceHref(`/record/cpd?${yearParam}${deleted ? 'deleted=1' : 'error=delete'}`));
}
