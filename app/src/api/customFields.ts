import { request } from './transport';
import { PANEL_SOURCE } from './details';
import type { CustomField, SetTaskFieldRequest } from '../contracts/customField';
import type { ApiTask } from '../types/api';

/** The user's own fields plus the ones that belong to the collection. */
export async function fetchCustomFields(collectionId: string): Promise<CustomField[]> {
  return request<CustomField[]>(`/custom-fields?collectionId=${encodeURIComponent(collectionId)}`);
}

const taskFieldPath = (taskId: string, fieldId: string) =>
  `/tasks/${encodeURIComponent(taskId)}/fields/${encodeURIComponent(fieldId)}`;

export async function apiSetTaskField(taskId: string, fieldId: string, input: SetTaskFieldRequest): Promise<ApiTask> {
  return request<ApiTask>(taskFieldPath(taskId, fieldId), {
    method: 'PUT',
    headers: PANEL_SOURCE,
    body: JSON.stringify(input),
  });
}

export async function apiClearTaskField(taskId: string, fieldId: string): Promise<void> {
  await request<unknown>(taskFieldPath(taskId, fieldId), { method: 'DELETE', headers: PANEL_SOURCE });
}
