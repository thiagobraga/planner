import { useCallback, useEffect, useRef } from 'react';

const RELEASES = ['mouseup', 'dragend'];

/**
 * Holds back a change of layout until the mouse button that is down is up
 * again. Done earlier, what is under the pointer moves between press and
 * release, and the browser drops the click. Returns false, and leaves the
 * change to the caller, when no button is down.
 */
export function useAfterPress(isWatching: boolean) {
  const isPressedRef = useRef(false);

  useEffect(() => {
    if (!isWatching) return;
    const press = () => { isPressedRef.current = true; };
    const release = () => { isPressedRef.current = false; };
    document.addEventListener('mousedown', press, true);
    RELEASES.forEach((type) => document.addEventListener(type, release, true));
    return () => {
      release();
      document.removeEventListener('mousedown', press, true);
      RELEASES.forEach((type) => document.removeEventListener(type, release, true));
    };
  }, [isWatching]);

  return useCallback((change: () => void) => {
    if (!isPressedRef.current) return false;
    const finish = () => {
      RELEASES.forEach((type) => document.removeEventListener(type, finish, true));
      // The click comes right after the mouseup.
      setTimeout(change);
    };
    RELEASES.forEach((type) => document.addEventListener(type, finish, true));
    return true;
  }, []);
}
