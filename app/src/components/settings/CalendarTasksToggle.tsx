import { PreferenceToggle } from './SettingsFields';
import { useI18n } from '../../i18n/I18nContext';

interface CalendarTasksToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled: boolean;
}

export function CalendarTasksToggle(props: CalendarTasksToggleProps) {
  const { t } = useI18n();
  return (
    <PreferenceToggle
      {...props}
      id="calendar-sync-tasks"
      title={t('settings.calendar.tasks')}
      description={t('settings.calendar.tasksDescription')}
    />
  );
}
