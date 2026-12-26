import type { CustomField, TaskFieldValue } from '../contracts/customField';

export function fieldValue(overrides: Partial<TaskFieldValue> = {}): TaskFieldValue {
  const value = overrides.value ?? '649';
  return {
    id: `value-${value}`,
    fieldId: 'field-pr',
    userId: null,
    collectionId: 'col',
    name: 'PR',
    icon: 'pull-request',
    color: null,
    value,
    url: null,
    href: null,
    display: value,
    ...overrides,
  };
}

export function customField(overrides: Partial<CustomField> = {}): CustomField {
  return {
    id: 'field-pr',
    userId: null,
    collectionId: 'col',
    name: 'PR',
    icon: 'pull-request',
    color: null,
    linkTemplate: null,
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
    ...overrides,
  };
}
