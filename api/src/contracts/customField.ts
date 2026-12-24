// Shared wire contract. api/src/contracts and app/src/contracts must stay
// byte-identical (infra/scripts/ci/check-contracts.sh): types only, no imports.

export type CustomFieldIcon =
  | 'link'
  | 'pull-request'
  | 'branch'
  | 'commit'
  | 'issue'
  | 'design'
  | 'document'
  | 'folder'
  | 'person'
  | 'tag';

/** Exactly one of `userId` (personal) and `collectionId` is set. */
export interface CustomField {
  id: string;
  userId: string | null;
  collectionId: string | null;
  name: string;
  icon: CustomFieldIcon;
  /** An http(s) address with `{value}` after the host. */
  linkTemplate: string | null;
  createdAt: string;
  updatedAt: string;
}

/** A field's value on one task, with what its chip needs to render. */
export interface TaskFieldValue {
  fieldId: string;
  /** The field's scope, so a client can tell whether the viewer may change it. */
  userId: string | null;
  collectionId: string | null;
  name: string;
  icon: CustomFieldIcon;
  value: string;
  /** The value's own link, which wins over the field's template. */
  url: string | null;
  /** Resolved by the server: own link, then template, then the value when it is a web address. */
  href: string | null;
  /** The value, or only its host when the value itself is the link. */
  display: string;
}

export interface CreateCustomFieldRequest {
  name: string;
  icon?: CustomFieldIcon;
  /** Omit for a personal field. */
  collectionId?: string;
  linkTemplate?: string | null;
}

/** A field's scope is fixed once created. */
export interface UpdateCustomFieldRequest {
  name?: string;
  icon?: CustomFieldIcon;
  linkTemplate?: string | null;
}

export interface SetTaskFieldRequest {
  value: string;
  url?: string | null;
}
