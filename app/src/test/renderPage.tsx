import { act, fireEvent, within } from '@testing-library/react';
import { Route, Routes } from 'react-router';
import { queryClient as client } from '../api/queryClient';
import { TaskDetailHost } from '../components/detail/TaskDetailHost';
import { PlannerDragProvider } from '../contexts/PlannerDragContext';
import { CollectionsPage } from '../pages/CollectionsPage';
import { DailyRoute } from '../pages/DailyRoutes';
import { InboxPage } from '../pages/InboxPage';
import { typeText } from './editableText';
import { renderWithProviders } from './render';

/** Renders the page of `path` over a stubbed `fetch` and waits for its data. */
export async function openPage(path: string) {
  // The one the app uses, because the save modules put what they create in its lists.
  client.clear();
  client.setDefaultOptions({ queries: { retry: false } });
  /** Waits until the page has nothing left to load or save. One answer can start the next request a turn later. */
  const settled = () =>
    act(async () => {
      for (let idleTurns = 0; idleTurns < 3; idleTurns = client.isFetching() ? 0 : idleTurns + 1) {
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    });
  renderWithProviders(
    <PlannerDragProvider>
      <Routes>
        <Route path="/inbox" element={<InboxPage />} />
        <Route path="/collection/:id" element={<CollectionsPage />} />
        <Route path="/daily/:view" element={<DailyRoute />} />
      </Routes>
      <TaskDetailHost />
    </PlannerDragProvider>,
    client,
    [path],
  );
  /** Focus loads the names a field can recognise. */
  const focus = async (field: HTMLElement) => {
    act(() => field.focus());
    await settled();
  };
  await settled();
  return { client, settled, focus };
}

export function enterText(field: HTMLElement, text: string) {
  act(() => field.focus());
  typeText(field, text);
  fireEvent.keyDown(field, { key: 'Enter' });
}

export const addField = (scope: HTMLElement) => within(scope).getByRole('textbox', { name: 'New task…' });
