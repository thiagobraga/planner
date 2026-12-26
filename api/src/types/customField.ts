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

/** What to do with one field of a task: replace its value and link, or clear them with a null value. */
export interface TaskFieldChange {
  fieldId: string;
  value: string | null;
  url: string | null;
}
