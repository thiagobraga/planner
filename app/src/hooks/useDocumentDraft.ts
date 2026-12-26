import { useCallback, useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, apiSaveTaskDocument, fetchTaskDocument } from '../api/client';
import { documentQueryKey } from '../api/detailKeys';
import { toServerContent } from '../utils/documentContent';
import type { DocumentNode, TaskDocumentDto } from '../contracts/document';
import type { DocumentDraftState } from '../types/detail';

export const AUTOSAVE_MS = 800;

// In memory only: an unsaved draft survives switching items or closing the
// panel within this tab, never a reload, and account content never reaches
// localStorage. Cleared on logout / session teardown.
const draftMemory = new Map<string, { draft: DocumentNode; base: TaskDocumentDto }>();

// Shared across surfaces: expanding the panel mounts the page while the panel's
// last save is still on its way, and only that response has the new revision.
const savesInFlight = new Map<string, Promise<TaskDocumentDto>>();

export function clearDocumentDrafts(): void {
  draftMemory.clear();
}

export { documentQueryKey };

function conflictCurrent(err: unknown): TaskDocumentDto | null {
  if (!(err instanceof ApiError) || err.code !== 'DOCUMENT_CONFLICT' || !Array.isArray(err.details)) return null;
  return (err.details[0] as { current?: TaskDocumentDto } | undefined)?.current ?? null;
}

/**
 * The editor's save loop: debounced compare-and-swap saves on the last known
 * revision. A remote change replaces the editor only while it holds no
 * unsaved edits; otherwise the next save meets the 409 and the user chooses.
 */
export function useDocumentDraft(taskId: string) {
  const qc = useQueryClient();
  const query = useQuery({ queryKey: documentQueryKey(taskId), queryFn: () => fetchTaskDocument(taskId) });
  const remembered = draftMemory.get(taskId);
  const [state, setState] = useState<DocumentDraftState>(() => remembered
    ? { status: 'dirty', base: remembered.base, draft: remembered.draft, conflict: null, error: null }
    : { status: 'saved', base: null, draft: null, conflict: null, error: null });
  // What the editor shows; `key` changes only when the editor must be replaced.
  const [view, setView] = useState<{ key: number; content: DocumentNode | null }>(() => ({
    key: remembered ? 1 : 0,
    content: remembered?.draft ?? null,
  }));
  const stateRef = useRef(state);
  const mountedRef = useRef(true);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveRef = useRef<() => Promise<void>>(async () => undefined);

  const clearTimer = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  }, []);

  const schedule = useCallback(() => {
    clearTimer();
    if (!mountedRef.current) return;
    timer.current = setTimeout(() => void saveRef.current(), AUTOSAVE_MS);
  }, [clearTimer]);

  const update = useCallback((patch: Partial<DocumentDraftState>) => {
    stateRef.current = { ...stateRef.current, ...patch };
    if (mountedRef.current) setState(stateRef.current);
  }, []);

  const settle = useCallback((sent: DocumentNode, saved: TaskDocumentDto) => {
    const latestMemory = draftMemory.get(taskId);
    if (stateRef.current.draft === sent && (!latestMemory || latestMemory.draft === sent)) {
      draftMemory.delete(taskId);
      update({ base: saved, draft: null, status: 'saved' });
      return;
    }
    const nextDraft = latestMemory?.draft ?? stateRef.current.draft;
    if (nextDraft) draftMemory.set(taskId, { draft: nextDraft, base: saved });
    update({ base: saved, status: 'dirty' });
    schedule();
  }, [schedule, taskId, update]);

  const save = useCallback(async () => {
    clearTimer();
    const { draft, base } = stateRef.current;
    if (!draft || !base || savesInFlight.has(taskId)) return;
    update({ status: 'saving', error: null });
    try {
      const request = apiSaveTaskDocument(taskId, toServerContent(draft), base.revision);
      savesInFlight.set(taskId, request);
      const saved = await request;
      qc.setQueryData(documentQueryKey(taskId), saved);
      settle(draft, saved);
    } catch (err) {
      clearTimer();
      const current = conflictCurrent(err);
      if (current) update({ status: 'conflict', conflict: current });
      else update({ status: 'error', error: err instanceof Error ? err.message : String(err) });
    } finally {
      savesInFlight.delete(taskId);
    }
  }, [clearTimer, qc, settle, taskId, update]);

  useEffect(() => {
    saveRef.current = save;
  }, [save]);

  useEffect(() => {
    const data = query.data;
    if (!data) return;
    const current = stateRef.current;
    if (current.draft) {
      if (!current.base) update({ base: data });
      return;
    }
    if (
      current.base?.revision === data.revision &&
      view.key > 0 &&
      (data.revision > 0 || JSON.stringify(current.base.content) === JSON.stringify(data.content))
    ) {
      return;
    }
    update({ base: data, status: 'saved' });
    setView((prev) => ({ key: prev.key + 1, content: data.content }));
  }, [query.data, update, view.key]);

  const edit = useCallback((content: DocumentNode) => {
    const { base, status } = stateRef.current;
    if (base) draftMemory.set(taskId, { draft: content, base });
    if (status === 'conflict') {
      update({ draft: content });
      return;
    }
    update({ draft: content, status: savesInFlight.has(taskId) ? 'saving' : 'dirty' });
    schedule();
  }, [schedule, taskId, update]);

  const reload = useCallback(() => {
    clearTimer();
    const current = stateRef.current.conflict;
    if (!current) return;
    draftMemory.delete(taskId);
    qc.setQueryData(documentQueryKey(taskId), current);
    update({ base: current, draft: null, conflict: null, status: 'saved' });
    setView((prev) => ({ key: prev.key + 1, content: current.content }));
  }, [clearTimer, qc, taskId, update]);

  const keepMine = useCallback(() => {
    clearTimer();
    const current = stateRef.current.conflict;
    if (!current) return;
    if (stateRef.current.draft) {
      draftMemory.set(taskId, { draft: stateRef.current.draft, base: current });
    }
    update({ base: current, conflict: null, status: 'dirty' });
    void save();
  }, [clearTimer, save, taskId, update]);

  // Leaving the item saves a pending edit right away instead of dropping it.
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      clearTimer();
      const { status, draft } = stateRef.current;
      if (draft && (status === 'dirty' || status === 'saving')) void saveRef.current();
    };
  }, [clearTimer]);

  // Declared after the cleanup above, so a surface that just closed has already sent its save.
  useEffect(() => {
    const { draft } = stateRef.current;
    if (!draft) return;
    const leaving = savesInFlight.get(taskId);
    if (!leaving) {
      schedule();
      return;
    }
    update({ status: 'saving' });
    leaving.then((saved) => settle(draft, saved), () => void saveRef.current());
  }, [schedule, settle, taskId, update]);

  return { state, view, query, edit, save, reload, keepMine };
}
