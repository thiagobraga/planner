import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setViewportWidth } from '../../test/collectionsShell';
import { useCollectionsSidebarStore } from '../collectionsSidebarStore';

const STORAGE_KEY = 'planner.collections.sidebarExpanded.v1';

const store = () => useCollectionsSidebarStore.getState();

async function reloadedStore() {
  vi.resetModules();
  return (await import('../collectionsSidebarStore')).useCollectionsSidebarStore.getState();
}

beforeEach(() => {
  localStorage.clear();
  setViewportWidth(1280);
  useCollectionsSidebarStore.setState({ isExpanded: true, isDrawerOpen: false, addRootOnOpen: false });
});
afterEach(() => vi.restoreAllMocks());

describe('collectionsSidebarStore', () => {
  it.each([
    [null, true],
    ['true', true],
    ['nonsense', true],
    ['false', false],
  ])('starts from the saved value %s as expanded=%s', async (saved, expected) => {
    if (saved !== null) localStorage.setItem(STORAGE_KEY, saved);
    expect((await reloadedStore()).isExpanded).toBe(expected);
  });

  it('remembers in this browser whether it is expanded', async () => {
    store().toggle();
    expect((await reloadedStore()).isExpanded).toBe(false);
    store().addRoot();
    expect((await reloadedStore()).isExpanded).toBe(true);
  });

  it('still toggles when the browser refuses storage', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('denied'); });
    store().toggle();
    expect(store().isExpanded).toBe(false);
  });

  it('opens only the drawer on phones and never saves it', async () => {
    setViewportWidth(390);
    store().toggle();
    expect(store()).toMatchObject({ isDrawerOpen: true, isExpanded: true });
    expect((await reloadedStore()).isDrawerOpen).toBe(false);
    store().toggle();
    expect(store().isDrawerOpen).toBe(false);
  });

  it.each([1280, 390])('forgets the request for a new collection once put away at %ipx', (width) => {
    setViewportWidth(width);
    store().addRoot();
    expect(store().addRootOnOpen).toBe(true);
    store().toggle();
    store().toggle();
    expect(store().addRootOnOpen).toBe(false);
  });

  it('keeps the newest page when an older one releases late', () => {
    const first = { onCollectionDeleted: vi.fn() };
    const second = { onCollectionDeleted: vi.fn() };
    const releaseFirst = store().registerPage(first);
    const releaseSecond = store().registerPage(second);
    releaseFirst();
    expect(store().pageHandlers).toBe(second);
    releaseSecond();
    expect(store().pageHandlers).toBeNull();
  });
});
