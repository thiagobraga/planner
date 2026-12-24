import { request } from './transport';
import { PANEL_SOURCE } from './details';
import type {
  CreateCustomFieldRequest,
  CustomField,
  SetTaskFieldRequest,
  UpdateCustomFieldRequest,
} from '../contracts/customField';
import type { ApiTask } from '../types/api';

/** What a collection offers the user, or without one every field the user may change. */
export async function fetchCustomFields(collectionId?: string): Promise<CustomField[]> {
  return request<CustomField[]>(collectionId ? `/custom-fields?collectionId=${encodeURIComponent(collectionId)}` : '/custom-fields');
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

export async function apiCreateCustomField(input: CreateCustomFieldRequest): Promise<CustomField> {
  return request<CustomField>('/custom-fields', { method: 'POST', headers: PANEL_SOURCE, body: JSON.stringify(input) });
}

export async function apiUpdateCustomField(fieldId: string, input: UpdateCustomFieldRequest): Promise<CustomField> {
  return request<CustomField>(`/custom-fields/${encodeURIComponent(fieldId)}`, {
    method: 'PATCH',
    headers: PANEL_SOURCE,
    body: JSON.stringify(input),
  });
}

export async function apiDeleteCustomField(fieldId: string): Promise<void> {
  await request<unknown>(`/custom-fields/${encodeURIComponent(fieldId)}`, { method: 'DELETE', headers: PANEL_SOURCE });
}
