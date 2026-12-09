import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiMoveTaskToCollection } from '../tasks';

afterEach(() => vi.unstubAllGlobals());

describe('apiMoveTaskToCollection', () => {
  it('sends nothing when the task is already in the target collection', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);

    await apiMoveTaskToCollection({ id: 't1', collectionId: 'col-1' }, 'col-1');

    expect(fetch).not.toHaveBeenCalled();
  });
});
