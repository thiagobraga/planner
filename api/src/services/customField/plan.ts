import type { FieldValueInput, TaskFieldChange } from "../../types/customField.js";
import { AppError } from "../../utils/AppError.js";
import { validationError } from "../task/validation.js";

export interface StoredValue extends FieldValueInput {
  id: string;
  field_id: string;
}

interface ValuePlan {
  added: (FieldValueInput & { id?: string })[];
  edited: (FieldValueInput & { id: string })[];
  removed: StoredValue[];
}

export function valueNotFound(): AppError {
  return new AppError({ code: "NOT_FOUND", message: "Custom field value not found", statusCode: 404 });
}

const has = (values: FieldValueInput[], wanted: FieldValueInput) =>
  values.some((entry) => entry.value === wanted.value && entry.url === wanted.url);

const distinct = <T extends FieldValueInput>(values: T[]) =>
  values.filter((entry, index) => !has(values.slice(0, index), entry));

/** The writes that take a field's current values on one task to what the change asks for. */
export function planChange(change: TaskFieldChange, current: StoredValue[]): ValuePlan {
  const plan: ValuePlan = { added: [], edited: [], removed: [] };
  switch (change.kind) {
    case "add":
      plan.added = distinct(change.values).filter((entry) => !has(current, entry) && !current.some((row) => row.id === entry.id));
      return plan;
    case "replace": {
      if (change.onlyIfSingle && current.length > 1) {
        throw new AppError({ code: "CONFLICT", message: "This field has several values on this task. Change them one at a time.", statusCode: 409 });
      }
      const outdated = current.filter((row) => !has(change.values, row));
      const missing = distinct(change.values).filter((entry) => !has(current, entry));
      // Reusing a row keeps its id valid for whoever has that value open.
      plan.edited = missing.slice(0, outdated.length).map((entry, index) => ({ ...entry, id: outdated[index].id }));
      plan.removed = outdated.slice(missing.length);
      plan.added = missing.slice(outdated.length);
      return plan;
    }
    case "edit": {
      const { to, valueId } = change;
      const row = current.find(({ id }) => id === valueId);
      if (!row) {
        if (to === null) return plan;
        throw valueNotFound();
      }
      if (to === null) plan.removed = [row];
      else if (!has([row], to)) {
        if (has(current, to)) throw validationError("value", "This field already has this value");
        plan.edited = [{ ...to, id: valueId }];
      }
      return plan;
    }
  }
}
