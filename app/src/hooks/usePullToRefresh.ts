import { useEffect, useState, type RefObject } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { IDLE, cancelPull, movePull, releasePull, startPull, type PullState } from '../utils/pullGesture';
import { getSyncStatus } from '../utils/socket';

const MIN_REFRESH_MS = 500;
const FAILED_MS = 2_500;

/** A tapped checkbox keeps focus, but nobody is typing in it. */
const TEXT_FIELD = 'input:not([type="checkbox"], [type="radio"]), textarea';

function isTyping(): boolean {
  const focused = document.activeElement;
  return focused instanceof HTMLElement && (focused.isContentEditable || focused.matches(TEXT_FIELD));
}

function isScrolled(from: Element, scroller: Element): boolean {
  for (let el: Element | null = from; el; el = el === scroller ? null : el.parentElement) {
    if (el.scrollTop > 0) return true;
  }
  return false;
}

/** Offline, a reload could hide changes that still wait to be sent. */
function isOnline(): boolean {
  return navigator.onLine && getSyncStatus() === 'connected';
}

/** Pulling down on the parent of `rootRef`, the page scroller, reloads the data on screen. */
export function usePullToRefresh(rootRef: RefObject<HTMLElement | null>): PullState {
  const queryClient = useQueryClient();
  const [state, setState] = useState<PullState>(IDLE);

  useEffect(() => {
    const scroller = rootRef.current?.parentElement;
    if (!scroller) return;

    const mounted = new AbortController();
    let touch = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let current = IDLE;

    const show = (next: PullState) => {
      current = next;
      setState(next);
    };

    const refresh = async () => {
      const [reload] = await Promise.allSettled([
        queryClient.refetchQueries({ type: 'active' }, { throwOnError: true }),
        new Promise((resolve) => { timer = setTimeout(resolve, MIN_REFRESH_MS); }),
      ]);
      if (mounted.signal.aborted) return;
      if (reload.status === 'fulfilled') {
        show(IDLE);
        return;
      }
      show({ phase: 'failed' });
      timer = setTimeout(() => show(IDLE), FAILED_MS);
    };

    const handleCancel = () => {
      touch.abort();
      show(cancelPull(current));
    };

    const handleEnd = (event: TouchEvent) => {
      touch.abort();
      // The browser still taps the row under the finger after a short pull.
      if (current.phase === 'pulling' && event.cancelable) event.preventDefault();
      show(releasePull(current));
      if (current.phase === 'refreshing') void refresh();
    };

    const handleStart = (event: TouchEvent) => {
      if (event.touches.length !== 1) {
        handleCancel();
        return;
      }
      const target = event.target as HTMLElement;
      if (current.phase !== 'idle' || isScrolled(target, scroller) || isTyping() || !isOnline()) return;

      const [{ clientX: x, clientY: y }] = event.touches;
      show(startPull(current, { x, y, at: event.timeStamp }));
      // On the target: a row that a sync removes mid-touch no longer bubbles its touchend.
      touch = new AbortController();
      target.addEventListener('touchend', handleEnd, { signal: touch.signal, passive: false });
      target.addEventListener('touchcancel', handleCancel, { signal: touch.signal });
    };

    const handleMove = (event: TouchEvent) => {
      if (current.phase !== 'tracking' && current.phase !== 'pulling') return;
      // Already prevented means dnd-kit picked the row up.
      if (event.touches.length !== 1 || event.defaultPrevented) {
        handleCancel();
        return;
      }
      const [{ clientX: x, clientY: y }] = event.touches;
      show(movePull(current, { x, y, at: event.timeStamp }));
      if (current.phase === 'pulling' && event.cancelable) event.preventDefault();
    };

    scroller.addEventListener('touchstart', handleStart, { signal: mounted.signal, passive: true });
    scroller.addEventListener('touchmove', handleMove, { signal: mounted.signal, passive: false });
    return () => {
      mounted.abort();
      touch.abort();
      clearTimeout(timer);
    };
  }, [queryClient, rootRef]);

  return state;
}
