'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { spaceHref } from '@/lib/hosts-server';
import { previewSpacesUser } from '@/lib/spaces-server';
import {
  createPracticeEntry,
  deletePracticeEntry as deleteEntry,
  logPracticeError,
  updatePracticeEntry,
  validatePracticeForm,
} from '@/lib/practice';
import type { PracticeFormState } from '@/lib/practice-shared';

// Each action checks access itself: Record is admin preview only, and the
// user id always comes from the session, never from the form.

const NO_ACCESS = 'You don’t have access to this page.';

export async function createPracticeAction(prev: PracticeFormState, formData: FormData): Promise<PracticeFormState> {
  const user = await previewSpacesUser();
  if (!user) return { ...prev, message: NO_ACCESS, attempt: prev.attempt + 1 };

  const result = validatePracticeForm(formData);
  if (!result.ok) {
    return { values: result.values, errors: result.errors, message: 'Check the fields marked below.', attempt: prev.attempt + 1 };
  }

  try {
    await createPracticeEntry(user.id, result.input);
  } catch (err) {
    await logPracticeError('[record/practice/create]', err);
    return { values: result.values, errors: {}, message: 'The entry couldn’t be saved. Please try again.', attempt: prev.attempt + 1 };
  }

  revalidatePath('/record', 'layout');
  redirect(await spaceHref('/record/practice?saved=1'));
}

export async function updatePracticeAction(id: string, prev: PracticeFormState, formData: FormData): Promise<PracticeFormState> {
  const user = await previewSpacesUser();
  if (!user) return { ...prev, message: NO_ACCESS, attempt: prev.attempt + 1 };

  const result = validatePracticeForm(formData);
  if (!result.ok) {
    return { values: result.values, errors: result.errors, message: 'Check the fields marked below.', attempt: prev.attempt + 1 };
  }

  let updated = false;
  try {
    updated = await updatePracticeEntry(user.id, id, result.input);
  } catch (err) {
    await logPracticeError('[record/practice/update]', err);
    return { values: result.values, errors: {}, message: 'The entry couldn’t be saved. Please try again.', attempt: prev.attempt + 1 };
  }
  if (!updated) {
    return { values: result.values, errors: {}, message: 'This entry can’t be edited. It may have been deleted.', attempt: prev.attempt + 1 };
  }

  revalidatePath('/record', 'layout');
  redirect(await spaceHref('/record/practice?saved=1'));
}

export async function deletePracticeAction(id: string): Promise<void> {
  const user = await previewSpacesUser();
  if (!user) redirect(await spaceHref('/record/practice'));

  let deleted = false;
  try {
    deleted = await deleteEntry(user.id, id);
  } catch (err) {
    await logPracticeError('[record/practice/delete]', err);
    redirect(await spaceHref('/record/practice?error=delete'));
  }

  revalidatePath('/record', 'layout');
  redirect(await spaceHref(`/record/practice?${deleted ? 'deleted=1' : 'error=delete'}`));
}
