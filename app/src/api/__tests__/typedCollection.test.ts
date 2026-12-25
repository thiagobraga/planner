import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ApiCollection } from '../../types/api';
import { PALETTE_COLORS } from '../collections';
import { queryClient } from '../queryClient';
import { ApiError, request } from '../transport';
import { typedCollectionId } from '../typedCollection';

vi.mock('../transport', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../transport')>()),
  request: vi.fn(),
}));

const collection = (id: string, name: string, fields: Partial<ApiCollection> = {}) =>
  ({ id, name, color: '#000', parentId: null, isArchived: false, ...fields }) as ApiCollection;

const nameTaken = new ApiError({ message: 'Validation failed', code: 'VALIDATION_ERROR', status: 400 });

/** What the server has. */
let stored: ApiCollection[] = [];
let created: unknown[] = [];
let failure: Error | undefined;

const cachedNames = () => queryClient.getQueryData<ApiCollection[]>(['collections'])?.map(({ name }) => name);

describe('typedCollectionId', () => {
  beforeEach(() => {
    queryClient.clear();
    stored = [collection('work', 'Work'), collection('saude', 'Saúde', { parentId: 'work' })];
    created = [];
    failure = undefined;
    vi.mocked(request).mockImplementation(async (_path, { method = 'GET', body } = {}) => {
      if (method === 'GET') return stored;
      if (failure) throw failure;
      const input = JSON.parse(String(body)) as ApiCollection;
      if (stored.some(({ name, parentId }) => !parentId && name.toLowerCase() === input.name.toLowerCase())) throw nameTaken;
      const added = collection(`id-${input.name}`, input.name, input);
      created.push(input);
      stored = [...stored, added];
      return added;
    });
  });
  afterEach(() => queryClient.clear());

  it('is the id of a collection that exists, or nothing, without a request', async () => {
    expect(await typedCollectionId({ collectionId: 'work' })).toBe('work');
    expect(await typedCollectionId({})).toBeUndefined();
    expect(request).not.toHaveBeenCalled();
  });

  it('creates a new one at the top level, with the colour the sidebar would give it', async () => {
    expect(await typedCollectionId({ newCollectionName: 'Garden' })).toBe('id-Garden');
    expect(created).toEqual([{ name: 'Garden', color: PALETTE_COLORS[2], parentId: null }]);
  });

  it('puts the created one in the list the app shows', async () => {
    queryClient.setQueryData(['collections'], stored);
    await typedCollectionId({ newCollectionName: 'Garden' });
    expect(cachedNames()).toEqual(['Work', 'Saúde', 'Garden']);
  });

  it('keeps the created one when a list read before it arrives late', async () => {
    const answers: (() => void)[] = [];
    const late = queryClient.fetchQuery({
      queryKey: ['collections'],
      queryFn: () => new Promise<ApiCollection[]>((resolve) => { const early = stored; answers.push(() => resolve(early)); }),
    });
    const cancelled = expect(late).rejects.toThrow();

    await typedCollectionId({ newCollectionName: 'Garden' });
    answers.forEach((answer) => answer());
    await cancelled;
    expect(cachedNames()).toEqual(['Work', 'Saúde', 'Garden']);
  });

  it('finds a name the list did not hold yet when it was typed, at any level, ignoring case and accents', async () => {
    expect(await typedCollectionId({ newCollectionName: 'saude' })).toBe('saude');
    expect(created).toEqual([]);
  });

  it('finds the one another device created after the list was loaded, and shows it', async () => {
    queryClient.setQueryData(['collections'], stored);
    stored = [...stored, collection('garden', 'Garden')];

    expect(await typedCollectionId({ newCollectionName: 'garden' })).toBe('garden');
    expect(created).toEqual([]);
    expect(cachedNames()).toContain('Garden');
  });

  it('creates one collection for two tasks typed in a row', async () => {
    const ids = await Promise.all([
      typedCollectionId({ newCollectionName: 'Jardím' }),
      typedCollectionId({ newCollectionName: 'jardim' }),
    ]);
    expect(ids).toEqual(['id-Jardím', 'id-Jardím']);
    expect(created).toHaveLength(1);
  });

  it('fails when the collection cannot be created, and works on the next try', async () => {
    failure = new ApiError({ message: 'down', code: 'HTTP_ERROR', status: 500 });
    await expect(typedCollectionId({ newCollectionName: 'Garden' })).rejects.toBe(failure);

    failure = undefined;
    expect(await typedCollectionId({ newCollectionName: 'Garden' })).toBe('id-Garden');
  });

  it('creates nothing when it cannot be known which names are taken', async () => {
    vi.mocked(request).mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await expect(typedCollectionId({ newCollectionName: 'Garden' })).rejects.toThrow('Failed to fetch');
    expect(created).toEqual([]);
  });

  it('fails with the reason of the server when the name is refused but no collection has it', async () => {
    failure = nameTaken;
    await expect(typedCollectionId({ newCollectionName: 'Garden' })).rejects.toBe(nameTaken);
  });
});
