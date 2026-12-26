import { matchPath } from 'react-router';

const TASK_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const TASK_PAGE_ROUTE = '/task/:id';

export function isTaskId(value: string | null | undefined): value is string {
  return Boolean(value && TASK_ID.test(value));
}

export function taskPagePath(taskId: string): string {
  return `/task/${taskId}`;
}

export function isTaskPage(pathname: string): boolean {
  return matchPath(TASK_PAGE_ROUTE, pathname) !== null;
}
