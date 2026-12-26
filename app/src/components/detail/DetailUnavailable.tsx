import { useI18n } from '../../i18n/I18nContext';

/** What stands in for an item that is loading, missing or failed to load. */
export function DetailUnavailable({ pending, message, onRetry }: { pending: boolean; message: string; onRetry: (() => void) | null }) {
  const { t } = useI18n();
  return (
    <>
      <p role={pending ? 'status' : 'alert'} className="detail-state-text">{message}</p>
      {onRetry && <button type="button" className="detail-button" onClick={onRetry}>{t('detail.retry')}</button>}
    </>
  );
}
