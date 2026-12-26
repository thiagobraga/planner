import { useEffect } from 'react';
import { useNoticeStore } from '../stores/noticeStore';

const VISIBLE_MS = 6000;

/** One short-lived message for the whole app; the next one replaces it. */
export function Notice() {
  const notice = useNoticeStore((state) => state.notice);
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => useNoticeStore.setState({ notice: null }), VISIBLE_MS);
    return () => window.clearTimeout(timer);
  }, [notice]);

  if (!notice) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-6 z-[110] flex justify-center px-4 sm:inset-x-auto sm:bottom-6 sm:right-6 sm:px-0">
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-auto max-w-[360px] rounded-md border border-border px-3 py-2 text-[13px] leading-6 text-ink shadow-overlay"
        style={{ backgroundColor: 'var(--planner-overlay-bg)' }}
      >
        {notice.text}
      </div>
    </div>
  );
}
