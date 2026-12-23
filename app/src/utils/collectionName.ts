import { stripAccents } from './labelName';

/** Names with the same key are one collection: case, accents, spaces, '_' and '-' do not count. */
export function collectionNameKey(name: string): string {
  return stripAccents(name).toLowerCase().replace(/[\s_-]/g, '');
}
