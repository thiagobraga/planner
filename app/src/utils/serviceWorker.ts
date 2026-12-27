import type { registerSW } from 'virtual:pwa-register';

export function registerServiceWorker(register: typeof registerSW): void {
  register({ immediate: true });
}
