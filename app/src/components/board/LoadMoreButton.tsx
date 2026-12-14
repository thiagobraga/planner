import { useI18n } from '../../i18n/I18nContext';
import { Button } from '../ui/Button';

export function LoadMoreButton({ onClick }: { onClick: () => void }) {
  const { t } = useI18n();
  return (
    // Two 24px rows keep everything below the 40px button on the page's baseline.
    <div className="flex h-12 items-center justify-center">
      <Button variant="secondary" size="lg" data-testid="column-load-more" onClick={onClick}>
        {t('board.loadMore')}
      </Button>
    </div>
  );
}
