import { useI18n } from '../../i18n/I18nContext';
import type { ProgressBarProps } from '../../types/ui';

// Done-of-total bar with its count; callers skip it when there is nothing to count.
export function ProgressBar({ done, total, className = '' }: ProgressBarProps) {
  const { t } = useI18n();
  return (
    <div className={`ui-progress flex items-center gap-2 text-[11px] text-ink-light ${className}`}>
      <div
        className="h-1 flex-1 overflow-hidden rounded-xs bg-border-subtle"
        role="progressbar"
        aria-label={t('detail.progress')}
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={done}
      >
        <span className="block h-full bg-moss" style={{ width: `${Math.round((100 * done) / total)}%` }} />
      </div>
      <span>{t('board.progressCount', { done, total })}</span>
    </div>
  );
}
