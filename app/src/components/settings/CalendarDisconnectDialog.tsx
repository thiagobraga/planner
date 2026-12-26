import { useRef, useState } from 'react';
import { ConfirmModal } from '../ConfirmModal';
import { Checkbox } from '../ui/Checkbox';
import { useDialogKeys } from '../../hooks/useDialogKeys';
import { useI18n } from '../../i18n/I18nContext';

interface CalendarDisconnectDialogProps {
  /** The calendar the user may also delete, or null when Google would not let Planner do it. */
  deletableCalendar: string | null;
  onConfirm: (deleteCalendar: boolean) => void;
  onCancel: () => void;
}

export function CalendarDisconnectDialog({ deletableCalendar, onConfirm, onCancel }: CalendarDisconnectDialogProps) {
  const { t } = useI18n();
  const ref = useRef<HTMLDivElement>(null);
  const onKeyDown = useDialogKeys(ref, onCancel);
  const [deleteCalendar, setDeleteCalendar] = useState(false);

  return (
    <div ref={ref} onKeyDown={onKeyDown}>
      <ConfirmModal
        isOpen
        title={t('settings.calendar.disconnectTitle')}
        message={t('settings.calendar.disconnectMessage')}
        confirmLabel={t('settings.calendar.disconnect')}
        onConfirm={() => onConfirm(deleteCalendar)}
        onCancel={onCancel}
      >
        {deletableCalendar && (
          <Checkbox
            checked={deleteCalendar}
            onChange={(event) => setDeleteCalendar(event.target.checked)}
            label={t('settings.calendar.deleteCalendar', { name: deletableCalendar })}
          />
        )}
      </ConfirmModal>
    </div>
  );
}
