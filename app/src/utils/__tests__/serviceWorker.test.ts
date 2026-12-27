import { afterEach, describe, expect, it, vi } from 'vitest';
import type { RegisterSWOptions } from 'vite-plugin-pwa/types';
import { registerServiceWorker } from '../serviceWorker';

function registerWithFakePlugin() {
  let options: RegisterSWOptions = {};
  registerServiceWorker((given = {}) => {
    options = given;
    return async () => {};
  });
  const pluginDefaultReload = () => window.location.reload();
  return {
    options,
    activateUpdate: () => (options.onNeedReload ?? pluginDefaultReload)(),
  };
}

describe('registerServiceWorker', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('keeps the page when an updated worker activates, so Refresh loads once', () => {
    const reload = vi.spyOn(window.location, 'reload').mockImplementation(() => {});

    registerWithFakePlugin().activateUpdate();

    expect(reload).not.toHaveBeenCalled();
  });

  it('registers without waiting for the window load event', () => {
    expect(registerWithFakePlugin().options.immediate).toBe(true);
  });
});
