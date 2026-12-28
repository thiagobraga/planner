import { Pencil, Trash2 } from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import type { SectionContextMenuState } from '../../types/collections';
import { ContextMenu } from '../ui/ContextMenu';

interface SectionContextMenuProps {
  menu: SectionContextMenuState;
  onClose: () => void;
  onEdit: (sectionId: string) => void;
  onDelete: (sectionId: string) => void;
}

export function SectionContextMenu({ menu, onClose, onEdit, onDelete }: SectionContextMenuProps) {
  const { t } = useI18n();
  return (
    <ContextMenu
      position={menu.position}
      onClose={onClose}
      items={[
        { type: 'item', label: t('common.rename'), icon: <Pencil size={14} />, onClick: () => onEdit(menu.sectionId) },
        { type: 'separator' },
        { type: 'item', label: t('common.delete'), icon: <Trash2 size={14} />, destructive: true, onClick: () => onDelete(menu.sectionId) },
      ]}
    />
  );
}
