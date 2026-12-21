import { usePreferences } from './usePreferences';
import type { ViewLayout } from '../types/view';

/** Whether completed tasks sort after the open ones: only in the List layout, and only while completed tasks are shown. */
export function useCompletedLast(layout: ViewLayout): boolean {
  const { data: prefs } = usePreferences();
  return (prefs?.moveCompletedToEnd ?? true) && !prefs?.hideCompletedTasks && layout === 'list';
}
