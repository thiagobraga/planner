import type { registerSW } from 'virtual:pwa-register';

// Without onNeedReload, vite-plugin-pwa reloads the page itself.
const skipPluginReload = () => {};

export function registerServiceWorker(register: typeof registerSW): void {
  register({ immediate: true, onNeedReload: skipPluginReload });
}
