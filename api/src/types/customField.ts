import type { CustomFieldIcon } from "../contracts/customField.js";

export interface CustomFieldRow {
  id: string;
  user_id: string | null;
  collection_id: string | null;
  name: string;
  icon: CustomFieldIcon;
  color: string | null;
  link_template: string | null;
  created_at: string;
  updated_at: string;
}

/** The list a field belongs to: one user's own, or one collection's. */
export interface CustomFieldScope {
  column: "user_id" | "collection_id";
  id: string;
}

export interface TaskFieldValueRow {
  id: string;
  task_id: string;
  field_id: string;
  user_id: string | null;
  collection_id: string | null;
  name: string;
  icon: CustomFieldIcon;
  color: string | null;
  link_template: string | null;
  value: string;
  url: string | null;
}

export interface FieldValueInput {
  value: string;
  url: string | null;
}

/** What to do with one field of a task. */
export type TaskFieldChange =
  /** A value the task already has is left out. With an `id`, sending it again adds nothing. */
  | { kind: "add"; fieldId: string; values: (FieldValueInput & { id?: string })[] }
  /** No values clears the field. `onlyIfSingle` refuses when that would erase several values. */
  | { kind: "replace"; fieldId: string; values: FieldValueInput[]; onlyIfSingle?: boolean }
  /** Null removes the value. */
  | { kind: "edit"; fieldId: string; valueId: string; to: FieldValueInput | null };
