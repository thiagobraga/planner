import { useBackTwiceToExit } from '../hooks/useBackTwiceToExit';
import { useI18n } from '../i18n/I18nContext';

export function BackExitToast() {
  const waiting = useBackTwiceToExit();
  const { t } = useI18n();

  if (!waiting) return null;

  // On phones the offset clears the navbar (64px) and the page toolbar (49px).
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(136px+env(safe-area-inset-bottom))] z-[110] flex justify-center px-4 sm:bottom-6">
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-auto rounded-md border border-border bg-(--planner-overlay-bg) px-3.5 py-2 text-[13px] leading-5 text-ink"
      >
        {t('shell.backToExit')}
      </div>
    </div>
  );
}
