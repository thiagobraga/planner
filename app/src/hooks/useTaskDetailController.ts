import { useEffect, useLayoutEffect, useRef } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router';
import { cancelPendingOpen, useTaskDetailStore } from '../stores/taskDetailStore';
import { useMediaQuery, PHONE_QUERY } from './useMediaQuery';
import { isTaskId, isTaskPage, taskPagePath } from '../utils/taskLinks';
import type { DetailLayout } from '../types/detail';

export const DETAIL_PARAM = 'task';
const PUSHED = 'detailPushed';

/**
 * The one detail controller: `?task=<id>` is the open item, so a reload or a
 * shared link reopens it and Back closes it. Opening from a closed panel
 * pushes a history entry, switching items replaces it, and closing pops it.
 * The task page never has a panel over it, so opening an item there goes to its page.
 */
export function useTaskDetailController(): string | null {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const locationRef = useRef(location);
  const prevTaskIdRef = useRef<string | null>(null);
  const raw = params.get(DETAIL_PARAM);
  const taskId = isTaskId(raw) && !isTaskPage(location.pathname) ? raw : null;

  useEffect(() => {
    cancelPendingOpen();
  }, [location.pathname]);

  useLayoutEffect(() => {
    locationRef.current = location;
    const wasOpen = prevTaskIdRef.current !== null;
    prevTaskIdRef.current = taskId;
    if (wasOpen && taskId === null) {
      const origin = useTaskDetailStore.getState().origin;
      useTaskDetailStore.setState({ taskId: null, origin: null });
      if (origin?.isConnected) {
        requestAnimationFrame(() => origin.focus({ preventScroll: true }));
      }
      return;
    }
    useTaskDetailStore.setState({ taskId });
  }, [location, taskId]);

  useEffect(() => {
    const currentState = () => (locationRef.current.state as Record<string, unknown> | null) ?? {};
    const historyFlag = () => Boolean(currentState()[PUSHED]);
    const target = (id: string | null) => {
      const search = new URLSearchParams(locationRef.current.search);
      if (id) search.set(DETAIL_PARAM, id);
      else search.delete(DETAIL_PARAM);
      const query = search.toString();
      return {
        pathname: locationRef.current.pathname,
        search: query ? `?${query}` : '',
        hash: locationRef.current.hash,
      };
    };
    useTaskDetailStore.setState({
      navigator: {
        open: (id, replace) => {
          if (isTaskPage(locationRef.current.pathname)) {
            void navigate(taskPagePath(id));
            return;
          }
          void navigate(
            target(id),
            replace
              ? { replace: true, state: { ...currentState(), [PUSHED]: historyFlag() } }
              : { state: { ...currentState(), [PUSHED]: true } },
          );
        },
        openPage: (id) => void navigate(taskPagePath(id)),
        close: () => {
          if (historyFlag()) navigate(-1);
          else navigate(target(null), { replace: true });
        },
      },
    });
    return () => useTaskDetailStore.setState({ navigator: null });
  }, [navigate]);

  return taskId;
}

/** Docked pane on desktop separated by a rule; bottom sheet on phones. */
export function useDetailLayout(): DetailLayout {
  const phone = useMediaQuery(PHONE_QUERY);
  return phone ? 'sheet' : 'dock';
}
