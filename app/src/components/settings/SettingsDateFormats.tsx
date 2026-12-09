import { useI18n } from '../../i18n/I18nContext';
import type { SettingsDateFormatsProps } from '../../types/settings';
import { Radio } from '../ui/Radio';
import { DATE_FORMAT_OPTIONS } from './settingsOptions';

export function SettingsDateFormats({
  dateFormat, dateDisplayFormat, displayLocale, disabled,
  onDateFormatChange, onDateDisplayFormatChange,
}: SettingsDateFormatsProps) {
  const { t } = useI18n();
  const radioClass = (selected: boolean) =>
    `w-full rounded-[6px] border px-3 py-3 transition-colors duration-[var(--motion-fast)] ${
      selected
        ? 'border-ink-light bg-[var(--planner-control-bg-hover)]'
        : 'border-border bg-[var(--planner-control-bg)] hover:bg-[var(--planner-control-bg-hover)]'
    }`;

  return (
    <>
      <section className="space-y-3 border-t border-[var(--planner-settings-separator)] pt-8">
        <h3 className="text-[10px] leading-5 tracking-[0.12em] uppercase text-ink-light font-medium">
          {t('settings.dailyDateFormat')}
        </h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {DATE_FORMAT_OPTIONS.map(({ value, label, example }) => (
            <Radio
              key={value}
              name="date-format"
              checked={dateFormat === value}
              onChange={() => onDateFormatChange(value)}
              disabled={disabled}
              label={
                <span className="flex flex-col">
                  <span>{example}</span>
                  <span className="text-[11px] text-ink-light opacity-70">{label}</span>
                </span>
              }
              className={radioClass(dateFormat === value)}
            />
          ))}
        </div>
      </section>

      <section className="space-y-3 border-t border-[var(--planner-settings-separator)] pt-8">
        <h3 className="text-[10px] leading-5 tracking-[0.12em] uppercase text-ink-light font-medium">
          {t('settings.dateDisplayFormat')}
        </h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {(['numeric', 'text'] as const).map((value) => {
            const selected = dateDisplayFormat === value;
            const example = value === 'numeric'
              ? (displayLocale === 'pt-BR' ? '5/8' : '8/5')
              : (displayLocale === 'pt-BR' ? '5 de ago.' : 'Aug 5');
            return (
              <Radio
                key={value}
                name="date-display-format"
                checked={selected}
                onChange={() => onDateDisplayFormatChange(value)}
                disabled={disabled}
                label={`${t(`settings.dateDisplayFormat.${value}`)} (${example})`}
                className={radioClass(selected)}
              />
            );
          })}
        </div>
      </section>
    </>
  );
}
