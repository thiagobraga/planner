import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';

const EXIT_WINDOW_MS = 2000;

function isInstalledAndroidApp(): boolean {
  return /android/i.test(navigator.userAgent)
    && window.matchMedia('(display-mode: standalone)').matches;
}

const entryIndex = (): unknown => (window.history.state as { idx?: unknown } | null)?.idx;
const shownUrl = () => window.location.pathname + window.location.search + window.location.hash;

/**
 * Makes the installed Android app ask before Back leaves it. The page cannot
 * cancel Back, so the first history entry (React Router's `idx` 0) gets a copy
 * on top: Back pops the copy, and only the next Back leaves. Returns whether
 * the app is waiting for that second press.
 */
export function useBackTwiceToExit(): boolean {
  const location = useLocation();
  const navigate = useNavigate();
  const navigateRef = useRef(navigate);
  const copyUrlRef = useRef<string | null>(null);
  const [waiting, setWaiting] = useState(false);

  useLayoutEffect(() => {
    navigateRef.current = navigate;
    if (copyUrlRef.current !== null && entryIndex() === 1) copyUrlRef.current = shownUrl();
  }, [location, navigate]);

  useEffect(() => {
    if (!isInstalledAndroidApp()) return;
    let timer: number | undefined;

    const resume = () => {
      window.clearTimeout(timer);
      setWaiting(false);
      if (entryIndex() !== 0) return;
      window.history.pushState({ ...window.history.state, idx: 1 }, '');
      copyUrlRef.current = shownUrl();
    };

    const onPopState = () => {
      window.clearTimeout(timer);
      const atRoot = entryIndex() === 0;
      setWaiting(atRoot);
      if (!atRoot) return;
      // A replace, such as closing a task from a shared link, only changed the
      // copy. Bring it to the root so Back does not undo it.
      const copyUrl = copyUrlRef.current;
      copyUrlRef.current = null;
      if (copyUrl !== null && copyUrl !== shownUrl()) navigateRef.current(copyUrl, { replace: true });
      timer = window.setTimeout(resume, EXIT_WINDOW_MS);
    };

    // Chrome's Back skips entries added without a user gesture, so the copy is
    // made on input, in the capture phase to come before any navigation.
    window.addEventListener('pointerdown', resume, true);
    window.addEventListener('keydown', resume, true);
    window.addEventListener('popstate', onPopState);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pointerdown', resume, true);
      window.removeEventListener('keydown', resume, true);
      window.removeEventListener('popstate', onPopState);
    };
  }, []);

  return waiting;
}
