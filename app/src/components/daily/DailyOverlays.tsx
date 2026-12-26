import { Columns3, List } from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import { ContextMenu } from '../ui/ContextMenu';
import type { DailyPageContextMenuProps, DailyReorganizeConfirmProps } from '../../types/daily';

export function DailyReorganizeConfirm({
  isVisible,
  onConfirm,
  onCancel,
}: DailyReorganizeConfirmProps) {
  const { t } = useI18n();
  if (!isVisible) return null;

  return (
    <span className="reorganize-confirm inline-flex items-center gap-1 text-[13px]">
      {t('reorganize.confirm')}
      <button
        className="text-accent underline text-decoration-color-accent cursor-pointer hover:opacity-80"
        onClick={() => {
          onConfirm().catch((err) => console.error('Reorganize failed', err));
        }}
      >
        {t('common.yes')}
      </button>
      <span>·</span>
      <button
        className="text-accent underline text-decoration-color-accent cursor-pointer hover:opacity-80"
        onClick={onCancel}
      >
        {t('common.no')}
      </button>
    </span>
  );
}

export function DailyPageContextMenu({
  position,
  layout,
  view,
  hideCompletedTasks,
  showNotes,
  onClose,
  onSetHideCompletedTasks,
  onSetShowNotes,
}: DailyPageContextMenuProps) {
  const { t } = useI18n();
  if (!position) return null;

  return (
    <ContextMenu
      caret={false}
      position={position}
      onClose={onClose}
      items={[
        {
          type: 'item',
          label: t('view.layout.list'),
          icon: <List size={14} />,
          checked: layout === 'list',
          onClick: () => view.setLayout('list'),
        },
        {
          type: 'item',
          label: t('view.layout.columns'),
          icon: <Columns3 size={14} />,
          checked: layout === 'columns',
          onClick: () => view.setLayout('columns'),
        },
        { type: 'separator' },
        {
          type: 'item',
          label: t('view.style.notebook'),
          checked: view.style === 'notebook',
          onClick: () => view.setStyle('notebook'),
        },
        {
          type: 'item',
          label: t('view.style.cards'),
          checked: view.style === 'cards',
          onClick: () => view.setStyle('cards'),
        },
        { type: 'separator' },
        {
          type: 'item',
          label: `${hideCompletedTasks ? '○' : '✓'} ${t('visibility.completedTasks')}`,
          onClick: () => onSetHideCompletedTasks(!hideCompletedTasks),
        },
        {
          type: 'item',
          label: `${showNotes ? '✓' : '○'} ${t('visibility.notes')}`,
          onClick: () => onSetShowNotes(!showNotes),
        },
      ]}
    />
  );
}
