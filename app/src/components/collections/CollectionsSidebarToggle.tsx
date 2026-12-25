import { PanelLeft } from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import {
  COLLECTIONS_SIDEBAR_ID,
  COLLECTIONS_SIDEBAR_TOGGLE_ID,
  useCollectionsSidebarStore,
  useCollectionsSidebarView,
} from '../../stores/collectionsSidebarStore';
import './CollectionsSidebar.css';

export function CollectionsSidebarToggle({ placement }: { placement: 'bar' | 'header' }) {
  const { t } = useI18n();
  const { isPhone, isShown } = useCollectionsSidebarView();
  const toggle = useCollectionsSidebarStore((state) => state.toggle);
  if (isPhone !== (placement === 'header')) return null;

  return (
    <button
      id={COLLECTIONS_SIDEBAR_TOGGLE_ID}
      type="button"
      className={`collections-sidebar-toggle collections-sidebar-toggle--${placement}`}
      aria-label={t('collections.sidebar')}
      title={t('collections.sidebar')}
      aria-expanded={isShown}
      aria-controls={isShown ? COLLECTIONS_SIDEBAR_ID : undefined}
      onClick={toggle}
    >
      <PanelLeft size={16} strokeWidth={1.5} aria-hidden="true" />
    </button>
  );
}
