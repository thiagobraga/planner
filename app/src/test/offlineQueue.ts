export function setNavigatorOnLine(value: boolean) {
  Object.defineProperty(window.navigator, 'onLine', { configurable: true, value });
}

/** fake-indexeddb is shared by the whole test file, so each test starts from an empty queue. */
export async function drainOfflineQueue() {
  const { getQueuedMutations, removeMutation } = await import('../utils/offlineQueue');
  for (const mutation of await getQueuedMutations()) await removeMutation(mutation.id);
}
