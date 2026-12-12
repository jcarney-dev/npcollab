'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { spaceHref } from '@/lib/hosts-server';
import { previewSpacesUser } from '@/lib/spaces-server';
import {
  createCaseEntry,
  deleteCaseEntry as deleteEntry,
  logCaseError,
  updateCaseEntry,
  validateCaseForm,
  type CaseValidation,
} from '@/lib/cases';
import type { CaseFormState } from '@/lib/cases-shared';

// Each action checks access itself: Record is admin preview only, and the
// user id always comes from the session, never from the form. Entry text is
// never logged, and validation errors never repeat it.

const NO_ACCESS = 'You don’t have access to this page.';

function invalid(result: Extract<CaseValidation, { ok: false }>, prev: CaseFormState): CaseFormState {
  return {
    values: result.values,
    errors: result.errors,
    message: result.identifierFound
      ? 'This entry looks like it may identify a patient. Check the fields marked below and remove the details before saving.'
      : 'Check the fields marked below.',
    attempt: prev.attempt + 1,
  };
}

export async function createCaseAction(prev: CaseFormState, formData: FormData): Promise<CaseFormState> {
  const user = await previewSpacesUser();
  if (!user) return { ...prev, message: NO_ACCESS, attempt: prev.attempt + 1 };

  const result = validateCaseForm(formData);
  if (!result.ok) return invalid(result, prev);

  try {
    await createCaseEntry(user.id, result.input);
  } catch (err) {
    await logCaseError('[record/cases/create]', err);
    return { values: result.values, errors: {}, message: 'The entry couldn’t be saved. Please try again.', attempt: prev.attempt + 1 };
  }

  revalidatePath('/record', 'layout');
  redirect(await spaceHref('/record/cases?saved=1'));
}

export async function updateCaseAction(id: string, prev: CaseFormState, formData: FormData): Promise<CaseFormState> {
  const user = await previewSpacesUser();
  if (!user) return { ...prev, message: NO_ACCESS, attempt: prev.attempt + 1 };

  const result = validateCaseForm(formData);
  if (!result.ok) return invalid(result, prev);

  let updated = false;
  try {
    updated = await updateCaseEntry(user.id, id, result.input);
  } catch (err) {
    await logCaseError('[record/cases/update]', err);
    return { values: result.values, errors: {}, message: 'The entry couldn’t be saved. Please try again.', attempt: prev.attempt + 1 };
  }
  if (!updated) {
    return { values: result.values, errors: {}, message: 'This entry can’t be edited. It may have been deleted.', attempt: prev.attempt + 1 };
  }

  revalidatePath('/record', 'layout');
  redirect(await spaceHref('/record/cases?saved=1'));
}

export async function deleteCaseAction(id: string): Promise<void> {
  const user = await previewSpacesUser();
  if (!user) redirect(await spaceHref('/record/cases'));

  let deleted = false;
  try {
    deleted = await deleteEntry(user.id, id);
  } catch (err) {
    await logCaseError('[record/cases/delete]', err);
    redirect(await spaceHref('/record/cases?error=delete'));
  }

  revalidatePath('/record', 'layout');
  redirect(await spaceHref(`/record/cases?${deleted ? 'deleted=1' : 'error=delete'}`));
}
