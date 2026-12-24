import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useCollectionsSidebarStore } from '../collectionsSidebarStore';

const store = () => useCollectionsSidebarStore.getState();

beforeEach(() => store().close());
afterEach(() => store().close());

describe('collectionsSidebarStore', () => {
  it('starts closed and toggles', () => {
    expect(store().isOpen).toBe(false);
    store().toggle();
    expect(store().isOpen).toBe(true);
    store().toggle();
    expect(store().isOpen).toBe(false);
  });

  it('forgets the request for a new collection once closed', () => {
    store().open({ addRoot: true });
    expect(store().addRootOnOpen).toBe(true);
    store().close();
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
