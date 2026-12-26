import type { TaskDetailField } from '../contracts/taskDetail';

/** What a chip and a save need to know about a field, whether or not the task has a value for it yet. */
export type TaskFieldRef = Pick<TaskDetailField, 'fieldId' | 'userId' | 'collectionId' | 'name' | 'icon' | 'color'>;
