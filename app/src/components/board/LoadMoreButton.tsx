import { useI18n } from '../../i18n/I18nContext';
import { Button } from '../ui/Button';

export function LoadMoreButton({ onClick }: { onClick: () => void }) {
  const { t } = useI18n();
  return (
    // A full 24px row keeps everything below on the page's baseline.
    <div className="flex h-6 items-center justify-center">
      <Button variant="secondary" size="xs" className="w-full" data-testid="column-load-more" onClick={onClick}>
        {t('board.loadMore')}
      </Button>
    </div>
  );
}
