import { ApiError } from '../api/client';
import type { CustomField } from '../contracts/customField';
import type { TaskDetailField } from '../contracts/taskDetail';

/** What a chip and a save need to know about a field, whether or not the task has a value for it yet. */
export type TaskFieldRef = Pick<TaskDetailField, 'fieldId' | 'userId' | 'collectionId' | 'name' | 'icon'>;

export interface FormErrors {
  /** Messages by input name, for the inputs the form has. */
  inputs: Partial<Record<string, string>>;
  form: string | null;
}

/** The address when it opens a web page, else null: anything else a value holds must never become a link. */
export function httpHref(href: string | null): string | null {
  return href && /^https?:\/\//i.test(href) ? href : null;
}

export function toFieldRef(field: CustomField): TaskFieldRef {
  return { fieldId: field.id, userId: field.userId, collectionId: field.collectionId, name: field.name, icon: field.icon };
}

/** A moved task can carry a field of a collection the viewer may not be in. */
export function isFromElsewhere(field: Pick<TaskDetailField, 'collectionId'>, taskCollectionId: string): boolean {
  return field.collectionId !== null && field.collectionId !== taskCollectionId;
}

/** Only its owner changes a personal field, and only its collection's members change a collection field. */
export function canChangeField(
  field: Pick<TaskDetailField, 'fieldId' | 'userId' | 'collectionId'>,
  viewer: { id: string | null; taskCollectionId: string; usableFields: CustomField[] },
): boolean {
  if (isFromElsewhere(field, viewer.taskCollectionId)) return viewer.usableFields.some((usable) => usable.id === field.fieldId);
  return field.userId === null || field.userId === viewer.id;
}

/** Fields to offer for a task: a collection field hides a personal one of the same name, then the ones already set drop out. */
export function offeredFields(fields: CustomField[], values: Pick<TaskDetailField, 'fieldId'>[]): CustomField[] {
  const nameKey = (field: CustomField) => field.name.toLowerCase();
  const collectionNames = new Set(fields.filter((field) => field.collectionId !== null).map(nameKey));
  const taken = new Set(values.map((value) => value.fieldId));
  return fields.filter((field) => !taken.has(field.id) && (field.collectionId !== null || !collectionNames.has(nameKey(field))));
}

/** Server messages placed next to the input they are about, or on the form when they match none. */
export function formErrors(error: unknown, inputNames: readonly string[], fallback: string): FormErrors {
  if (!error) return { inputs: {}, form: null };
  if (!(error instanceof ApiError)) return { inputs: {}, form: fallback };
  const known = error.fieldErrors().filter((detail) => inputNames.includes(detail.field));
  if (known.length === 0) return { inputs: {}, form: error.message };
  return { inputs: Object.fromEntries(known.map((detail) => [detail.field, detail.message])), form: null };
}
