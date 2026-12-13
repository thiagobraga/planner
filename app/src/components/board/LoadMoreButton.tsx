import { useI18n } from '../../i18n/I18nContext';
import { Button } from '../ui/Button';

export function LoadMoreButton({ onClick }: { onClick: () => void }) {
  const { t } = useI18n();
  return (
    <Button variant="secondary" size="xs" className="self-center" data-testid="column-load-more" onClick={onClick}>
      {t('board.loadMore')}
    </Button>
  );
}
