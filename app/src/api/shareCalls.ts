/** Calls with the same key share one run of `create` while it lasts, so what it creates exists once. */
export function shareCalls<T>(create: (name: string) => Promise<T>, keyOf: (name: string) => string): (name: string) => Promise<T> {
  const running = new Map<string, Promise<T>>();
  return (name) => {
    const key = keyOf(name);
    const run = running.get(key) ?? create(name).finally(() => running.delete(key));
    running.set(key, run);
    return run;
  };
}
