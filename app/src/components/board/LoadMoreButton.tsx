import { useI18n } from '../../i18n/I18nContext';
import { Button } from '../ui/Button';

// Whole 24px rows keep everything below the 40px button on the page's baseline.
// The list style has no card edges, so it gets a taller row to set the button apart.
export function LoadMoreButton({ onClick, list = false }: { onClick: () => void; list?: boolean }) {
  const { t } = useI18n();
  return (
    <div className={`flex items-center justify-center ${list ? 'h-[72px]' : 'h-12'}`}>
      <Button variant="secondary" size="lg" className="px-8!" data-testid="column-load-more" onClick={onClick}>
        {t('board.loadMore')}
      </Button>
    </div>
  );
}
