import { request } from './transport';
import { PANEL_SOURCE } from './details';
import type {
  AddTaskFieldRequest,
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

const taskFieldsPath = (taskId: string) => `/tasks/${encodeURIComponent(taskId)}/fields`;
const fieldValuePath = (taskId: string, valueId: string) => `${taskFieldsPath(taskId)}/values/${encodeURIComponent(valueId)}`;

export async function apiAddFieldValue(taskId: string, input: AddTaskFieldRequest): Promise<ApiTask> {
  return request<ApiTask>(taskFieldsPath(taskId), { method: 'POST', headers: PANEL_SOURCE, body: JSON.stringify(input) });
}

export async function apiChangeFieldValue(taskId: string, valueId: string, input: SetTaskFieldRequest): Promise<ApiTask> {
  return request<ApiTask>(fieldValuePath(taskId, valueId), { method: 'PATCH', headers: PANEL_SOURCE, body: JSON.stringify(input) });
}

export async function apiClearFieldValue(taskId: string, valueId: string): Promise<void> {
  await request<unknown>(fieldValuePath(taskId, valueId), { method: 'DELETE', headers: PANEL_SOURCE });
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
