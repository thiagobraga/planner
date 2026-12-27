import { fireEvent, render, screen, within } from '@testing-library/react';
import { QueryClientProvider } from '@tanstack/react-query';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { vi } from 'vitest';
import { AppShell } from '../components/AppShell';
import { PageHeader } from '../components/PageHeader';
import { CollectionsDetailRoute, CollectionsLanding, CollectionsLayout } from '../pages/CollectionsLayout';
import type { ApiCollection, CollectionView, Preferences } from '../types/api';
import { createTestQueryClient, queriesSettled } from './render';

export const WORK_ID = '11111111-1111-4111-8111-111111111111';
export const DESIGN_ID = '22222222-2222-4222-8222-222222222222';
export const HOME_ID = '33333333-3333-4333-8333-333333333333';

function collection(id: string, name: string, color: string, parentId: string | null, orderValue: number): ApiCollection {
  return {
    id, userId: 'u1', parentId, name, color, isInbox: false, isArchived: false, orderValue,
    createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
  };
}

export const collections: ApiCollection[] = [
  collection(WORK_ID, 'Work', '#65788a', null, 0),
  collection(DESIGN_ID, 'Design', '#b08b8a', WORK_ID, 0),
  collection(HOME_ID, 'Home', '#8a9a65', null, 1),
];

export const preferences: Preferences = {
  userId: 'u1', locale: 'en', timeZone: 'UTC', weekStart: 'sunday', theme: 'light',
  notificationsEnabled: false, font: 'lora', showDots: true, background: 'beige',
  smallCaps: false, hideCompletedTasks: false, showNotes: true,
  collapsedCollectionIds: [], boardViewModes: {},
};

export function emptyView(id: string): CollectionView {
  return {
    collectionId: id,
    collection: collections.find((item) => item.id === id)!,
    tasks: [], sections: [], statuses: [], completionStatusId: null, boardOrder: { status: {}, priority: {} },
  };
}

export function setViewportWidth(width: number): void {
  vi.spyOn(window, 'matchMedia').mockImplementation((query) => {
    const max = /max-width: (\d+)px/.exec(query);
    return {
      matches: max ? width <= Number(max[1]) : false,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    } as unknown as MediaQueryList;
  });
}

function DailyStub() {
  return (
    <>
      <PageHeader title="Daily" />
      <button type="button" onClick={(event) => event.stopPropagation()}>Outside</button>
    </>
  );
}

let client = createTestQueryClient();

export const shellSettled = () => queriesSettled(client);

export function renderShell(...history: string[]) {
  const router = createMemoryRouter(
    [{
      element: <AppShell />,
      children: [
        { path: '/daily', element: <DailyStub /> },
        {
          element: <CollectionsLayout />,
          children: [
            { path: '/collections', element: <CollectionsLanding /> },
            { path: '/collection/:id', element: <CollectionsDetailRoute /> },
          ],
        },
      ],
    }, { path: '/privacy', element: <h1>Privacy</h1> }],
    { initialEntries: history },
  );
  client = createTestQueryClient();
  const view = render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { ...view, router };
}

export const findToggle = () => screen.findByRole('button', { name: 'Collections sidebar' });

export const findCollectionsTab = async () =>
  within(await screen.findByRole('navigation', { name: 'Main navigation' })).getByRole('button', { name: 'Collections' });

export async function findSidebar() {
  await shellSettled();
  const sidebar = screen.getByRole('region', { name: 'Collection tree' });
  await within(sidebar).findByRole('link', { name: 'Work' });
  return sidebar;
}

export async function openDrawer() {
  await shellSettled();
  fireEvent.click(await findCollectionsTab());
  const drawer = screen.getByRole('dialog', { name: 'Collection tree' });
  await within(drawer).findByRole('link', { name: 'Work' });
  return drawer;
}

export const querySidebar = () => screen.queryByLabelText('Collection tree');

export function chooseRowAction(sidebar: HTMLElement, name: string, action: string) {
  fireEvent.contextMenu(within(sidebar).getByRole('link', { name }), { clientX: 100, clientY: 100 });
  fireEvent.click(screen.getByRole('menuitem', { name: action }));
}
