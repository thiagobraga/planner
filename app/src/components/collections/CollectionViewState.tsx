import { useI18n } from '../../i18n/I18nContext';
import { PageHeader } from '../PageHeader';
import { Button } from '../ui/Button';

export function CollectionNotFound() {
  const { t } = useI18n();
  return <PageHeader title={t('collections.notFound')} />;
}

export function CollectionLoadState({ failed, onRetry }: { failed: boolean; onRetry: () => void }) {
  const { t } = useI18n();
  return failed ? (
    <div className="flex flex-col items-start gap-6">
      <PageHeader title={t('collections.loadFailed')} />
      <Button onClick={onRetry}>{t('collections.retry')}</Button>
    </div>
  ) : (
    <p className="m-0 text-sm text-ink-light" role="status">{t('common.loading')}</p>
  );
}
