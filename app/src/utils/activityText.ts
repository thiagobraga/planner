import type { ActivityEntry } from '../types/activity';
import type { TranslationKey } from '../types/i18n';

const VERBS: Record<string, TranslationKey> = {
  created: 'activity.created',
  updated: 'activity.updated',
  completed: 'activity.completed',
  uncompleted: 'activity.reopened',
  reopened: 'activity.reopened',
  deleted: 'activity.deleted',
  archived: 'activity.archived',
  moved: 'activity.moved',
  claimed: 'activity.claimed',
  released: 'activity.released',
  comment_created: 'activity.commentCreated',
  comment_updated: 'activity.commentUpdated',
  comment_deleted: 'activity.commentDeleted',
};

/** Tasks have no entry: a quoted title alone already reads as a task. */
const KINDS: Record<string, TranslationKey> = {
  collection: 'activity.kind.collection',
  section: 'activity.kind.section',
  status: 'activity.kind.status',
  label: 'activity.kind.label',
  custom_field: 'activity.kind.customField',
  habit: 'activity.kind.habit',
  habit_group: 'activity.kind.habitGroup',
  preferences: 'activity.kind.preferences',
};

const FIELDS: Record<string, TranslationKey> = {
  title: 'activity.field.title',
  description: 'activity.field.notes',
  document: 'activity.field.notes',
  priority: 'activity.field.priority',
  collectionId: 'activity.field.collection',
  sectionId: 'activity.field.section',
  parentTaskId: 'activity.field.parent',
  dueDate: 'activity.field.date',
  dueTime: 'activity.field.date',
  dueTimezone: 'activity.field.date',
  deadlineDate: 'activity.field.deadline',
  deadlineTime: 'activity.field.deadline',
  deadlineTimezone: 'activity.field.deadline',
  durationMinutes: 'activity.field.duration',
  recurrenceRule: 'activity.field.repeat',
  labelIds: 'activity.field.tags',
  type: 'activity.field.type',
  statusId: 'activity.field.status',
  customFields: 'activity.field.customFields',
};

export function activityVerb(eventType: string): TranslationKey | undefined {
  return VERBS[eventType] ?? VERBS[eventType.slice(eventType.lastIndexOf('_') + 1)];
}

export function activityKind(entityType: string): TranslationKey | undefined {
  return KINDS[entityType];
}

export function changedFields(entry: ActivityEntry): TranslationKey[] {
  const keys = (entry.afterData?.fields ?? []).flatMap((field) => FIELDS[field] ?? []);
  return [...new Set(keys)];
}
