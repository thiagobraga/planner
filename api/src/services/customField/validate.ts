import type { CustomFieldIcon } from "../../contracts/customField.js";
import type { FieldValueInput } from "../../types/customField.js";
import { validateColor } from "../../utils/color.js";
import { validationError } from "../task/validation.js";
import { UUID_RE } from "../document/schema.js";
import { isLinkTemplate, isSafeUrl } from "./link.js";

export const MAX_NAME = 60;
const MAX_VALUE = 500;
export const MAX_VALUES_PER_FIELD = 20;
const MAX_ADDRESS = 2048;

const ICONS: Record<CustomFieldIcon, true> = {
  link: true,
  "pull-request": true,
  branch: true,
  commit: true,
  issue: true,
  design: true,
  document: true,
  folder: true,
  person: true,
  tag: true,
};
export const CUSTOM_FIELD_ICONS = Object.keys(ICONS) as CustomFieldIcon[];

/** One line of trimmed text; lone surrogates cannot be stored or put in a link. */
function validateLine(field: string, input: unknown, max: number): string {
  const text = typeof input === "string" ? input.trim() : "";
  if (text.length < 1 || text.length > max || /[\p{Cc}\p{Cs}]/u.test(text)) {
    throw validationError(field, `Must be one line of 1 to ${max} characters`);
  }
  return text;
}

function validateAddress(field: string, input: unknown, isValid: (address: string) => boolean, message: string): string | null {
  if (input === undefined || input === null) return null;
  const address = typeof input === "string" ? input.trim() : "";
  if (address.length > MAX_ADDRESS || !isValid(address)) throw validationError(field, message);
  return address;
}

export const validateFieldName = (name: unknown): string => validateLine("name", name, MAX_NAME);

export function validateIcon(icon: unknown): CustomFieldIcon {
  if (typeof icon !== "string" || !Object.hasOwn(ICONS, icon)) {
    throw validationError("icon", `Icon must be one of ${CUSTOM_FIELD_ICONS.join(", ")}`);
  }
  return icon as CustomFieldIcon;
}

export const validateFieldColor = (color: unknown): string | null =>
  color === undefined || color === null ? null : validateColor(color);

export const validateLinkTemplate = (template: unknown): string | null =>
  validateAddress(
    "linkTemplate",
    template,
    isLinkTemplate,
    `Link template must be an http(s) address of at most ${MAX_ADDRESS} characters, without a user name or password, with {value} after the host`,
  );

export function validateValueId(id: unknown): string | undefined {
  if (id === undefined) return undefined;
  if (typeof id !== "string" || !UUID_RE.test(id)) throw validationError("id", "Must be a UUID");
  return id;
}

export function validateFieldValue(input: { value?: unknown; url?: unknown }): FieldValueInput {
  return {
    value: validateLine("value", input.value, MAX_VALUE),
    url: validateAddress(
      "url",
      input.url,
      isSafeUrl,
      `Link must be an http(s) address of at most ${MAX_ADDRESS} characters, without a user name or password`,
    ),
  };
}
