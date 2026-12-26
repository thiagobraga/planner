export function taskDetailQueryKey(taskId: string) {
  return ['task-detail', taskId] as const;
}

export function documentQueryKey(taskId: string) {
  return ['document', taskId] as const;
}

export const CUSTOM_FIELDS_KEY = ['custom-fields'] as const;

export const CALENDAR_KEY = ['calendar'] as const;
