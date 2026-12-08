export function taskDetailQueryKey(taskId: string) {
  return ['task-detail', taskId] as const;
}

export function documentQueryKey(taskId: string) {
  return ['document', taskId] as const;
}
