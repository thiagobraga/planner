import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useResolvedTheme } from '../useResolvedTheme';
import type { BackgroundPreference } from '../../types/theme';

type Listener = (e: MediaQueryListEvent) => void;

let matches: boolean;
let listeners: Set<Listener>;
const originalMatchMedia = window.matchMedia;

function setSystemDark(value: boolean) {
  matches = value;
  listeners.forEach((listener) => listener({ matches: value } as MediaQueryListEvent));
}

describe('useResolvedTheme', () => {
  beforeEach(() => {
    matches = false;
    listeners = new Set();
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      get matches() { return matches; },
      media: query,
      addEventListener: (_: string, listener: Listener) => listeners.add(listener),
      removeEventListener: (_: string, listener: Listener) => listeners.delete(listener),
    })) as unknown as typeof window.matchMedia;
  });

  afterEach(() => {
    window.matchMedia = originalMatchMedia;
  });

  it.each(['white', 'nord-light', 'nord-dark'] as const)('keeps %s fixed when OS appearance changes', (theme) => {
    const { result } = renderHook(() => useResolvedTheme(theme));
    act(() => setSystemDark(true));
    expect(result.current).toBe(theme);
  });

  it('follows the OS scheme when the preference is system', () => {
    matches = true;
    const { result } = renderHook(() => useResolvedTheme('system'));

    expect(result.current).toBe('dark');

    act(() => setSystemDark(false));
    expect(result.current).toBe('beige');
  });

  it('ignores the OS once the preference leaves system', () => {
    const { result, rerender } = renderHook(({ pref }) => useResolvedTheme(pref), {
      initialProps: { pref: 'system' as BackgroundPreference },
    });

    rerender({ pref: 'dark' });
    act(() => setSystemDark(false));

    expect(result.current).toBe('dark');
  });
});
