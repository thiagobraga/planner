import { request } from './transport';
import type { LabelSummary } from '../types/api';

// Labels --------------------------------------------------------------------

export const LABELS_KEY = ['labels'] as const;

export async function fetchLabels(): Promise<LabelSummary[]> {
  return request<LabelSummary[]>('/labels');
}

export async function apiCreateLabel(input: { name: string; color: string }): Promise<LabelSummary> {
  return request<LabelSummary>('/labels', { method: 'POST', body: JSON.stringify(input) });
}
