import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  CalendarDays,
  CalendarRange,
  ChevronRight,
  Clock,
  CornerDownLeft,
  Flag,
  FastForward,
  Repeat,
  Sun,
  Sunrise,
} from 'lucide-react';
import { usePreferences } from '../../../hooks/usePreferences';
import { useI18n } from '../../../i18n/I18nContext';
import type { TranslationKey } from '../../../i18n/catalogs';
import { apiParseDate } from '../../../api/client';
import { dateQuickOptions, formatShortDay } from '../../../utils/dateQuickOptions';
import type { DateQuickOptionKey } from '../../../types/utils';
import { recurrenceSummary } from '../../../utils/recurrenceSummary';
import { formatDurationLabel } from './durations';
import { Button } from '../Button';
import { MonthCalendar } from '../MonthCalendar';
import { Divider, ICON, ScreenClose, bareInput, quietFieldShell } from './parts';
import type { DatePreview, DateScreenProps } from '../../../types/ui';

const QUICK_ICONS: Record<DateQuickOptionKey, typeof Sun> = {
  today: Sun,
  tomorrow: Sunrise,
  weekend: CalendarRange,
  nextWeek: ArrowRight,
};

const QUICK_LABELS: Record<DateQuickOptionKey, TranslationKey> = {
  today: 'datePicker.today',
  tomorrow: 'datePicker.tomorrow',
  weekend: 'datePicker.weekend',
  nextWeek: 'datePicker.nextWeek',
};

const PARSE_DELAY_MS = 250;

export function DateScreen({
  draft, onChange, weekStart, example, onOpenTime, onOpenDeadline, onOpenRepeat, onQuickDate,
  onPostpone, postponeDate, postponing, postponeError, onSave, onRemove, onClose,
}: DateScreenProps) {
  const { t, locale } = useI18n();
  const { data: prefs } = usePreferences();
  const shortDay = (iso: string) => formatShortDay(iso, locale, prefs?.dateDisplayFormat);
  const [text, setText] = useState('');
  // The verdict for one query; a stale one (text changed since) reads as idle.
  const [parsed, setParsed] = useState<{ query: string; preview: DatePreview }>({ query: '', preview: { status: 'idle' } });
  const query = text.trim();
  const preview: DatePreview = query && parsed.query === query ? parsed.preview : { status: 'idle' };
  const quickOptions = useMemo(() => dateQuickOptions(new Date(), weekStart), [weekStart]);
  // Remount the calendar on a typed date so it pages to that month.
  const [calendarKey, setCalendarKey] = useState(0);

  useEffect(() => {
    if (!query) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      apiParseDate(query, locale, controller.signal)
        .then((result) => setParsed({ query, preview: result ? { status: 'found', result } : { status: 'none' } }))
        // A failed request says nothing about the text, so show no verdict rather than "not understood".
        .catch(() => setParsed({ query, preview: { status: 'idle' } }));
    }, PARSE_DELAY_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, locale]);

  const applyTyped = () => {
    if (preview.status !== 'found') return;
    const { date, time, recurrence } = preview.result;
    onChange({
      dueDate: date,
      ...(time ? { dueTime: time } : {}),
      ...(recurrence ? { recurrenceRule: recurrence } : {}),
    });
    setCalendarKey((key) => key + 1);
    setText('');
  };

  const timeLabel = draft.dueTime
    ? [draft.dueTime, draft.durationMinutes ? formatDurationLabel(draft.durationMinutes) : null].filter(Boolean).join(' · ')
    : t('datePicker.addTime');
  const repeatLabel = draft.recurrenceRule ? recurrenceSummary(draft.recurrenceRule, locale) : t('datePicker.repeat');
  const deadlineLabel = draft.deadlineDate
    ? [shortDay(draft.deadlineDate), draft.deadlineTime].filter(Boolean).join(', ')
    : t('datePicker.add');

  const chip =
    'flex h-8 min-w-0 cursor-pointer items-center gap-1.5 rounded-xs border border-border bg-(--planner-control-bg) px-2 text-left text-[12px] text-ink transition-colors duration-(--motion-fast) hover:border-ink-lighter hover:bg-(--planner-control-bg-hover)';
  const quickOption = 'flex h-6 w-full cursor-pointer items-center gap-2 rounded-xs border-none px-2 text-left text-sm text-ink transition-colors duration-(--motion-fast) hover:bg-[var(--planner-overlay-hover-bg)] disabled:cursor-not-allowed disabled:opacity-60';

  return (
    <>
      <div className="flex flex-col gap-2 px-3 pb-2 pt-3">
        <div>
          <div className="flex items-center gap-2">
            <label className={`${quietFieldShell} min-w-0 flex-1`}>
              <CalendarDays {...ICON} className="shrink-0 text-ink-light" />
              <input
                type="text"
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    applyTyped();
                  }
                }}
                placeholder={example}
                aria-label={t('datePicker.typeAria')}
                aria-describedby="task-date-picker-preview"
                className={bareInput}
              />
            </label>
            <ScreenClose onClose={onClose} />
          </div>
          <div id="task-date-picker-preview" aria-live="polite" className="min-h-0">
            {preview.status === 'found' && (
              <button
                type="button"
                onClick={applyTyped}
                className="date-picker-preview mt-1 flex h-6 w-full cursor-pointer items-center gap-2 rounded-xs border-none bg-transparent px-2 text-left text-[12px] text-ink hover:bg-border-subtle/30"
              >
                <span className="min-w-0 flex-1 truncate">
                  {[
                    shortDay(preview.result.date),
                    preview.result.time,
                    preview.result.recurrence ? recurrenceSummary(preview.result.recurrence, locale) : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
                <span className="flex shrink-0 items-center gap-1 text-ink-light">
                  <CornerDownLeft size={12} strokeWidth={1.5} aria-hidden="true" />
                  <span className="sr-only">{t('datePicker.enterToApply')}</span>
                </span>
              </button>
            )}
            {preview.status === 'none' && (
              <p className="date-picker-preview m-0 mt-1 h-6 px-2 text-[12px] leading-6 text-ink-light">{t('datePicker.notUnderstood')}</p>
            )}
          </div>
        </div>

        <ul className="m-0 flex list-none flex-col p-0" aria-label={t('datePicker.title')}>
          {onPostpone && (
            <li>
              <button type="button" onClick={onPostpone} disabled={postponing} className={`${quickOption} bg-transparent`}>
                <FastForward {...ICON} className="text-ink-light" />
                <span className="flex-1">{t('datePicker.postpone')}</span>
                {postponeDate && <span className="text-[12px] tabular-nums text-ink-light">{shortDay(postponeDate)}</span>}
              </button>
            </li>
          )}
          {quickOptions.map(({ key, date }) => {
            const Icon = QUICK_ICONS[key];
            const active = draft.dueDate === date;
            return (
              <li key={key}>
                <button
                  type="button"
                  aria-pressed={active}
                  disabled={postponing}
                  onClick={() => onQuickDate(date)}
                  className={`${quickOption} ${
                    active ? 'bg-[var(--planner-overlay-hover-bg)]' : 'bg-transparent'
                  }`}
                >
                  <Icon {...ICON} className={key === 'today' ? 'text-accent-text' : 'text-ink-light'} />
                  <span className="flex-1">{t(QUICK_LABELS[key])}</span>
                  <span className="text-[12px] tabular-nums text-ink-light">{shortDay(date)}</span>
                </button>
              </li>
            );
          })}
        </ul>
        {postponeError && <p role="alert" className="m-0 px-2 text-xs text-danger-text">{postponeError}</p>}
      </div>

      <Divider />

      <div className="flex flex-col gap-2 p-3">
        <div className="self-center">
          <MonthCalendar key={calendarKey} value={draft.dueDate} onSelect={(dueDate) => onChange({ dueDate })} weekStart={weekStart} density="compact" />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={onOpenTime} disabled={postponing} className={chip} title={timeLabel} aria-label={`${t('datePicker.addTime')}: ${timeLabel}`}>
            <Clock {...ICON} className="shrink-0 text-ink-light" />
            <span className="truncate">{timeLabel}</span>
          </button>
          <button type="button" onClick={onOpenRepeat} disabled={postponing} className={chip} title={repeatLabel} aria-label={`${t('datePicker.repeat')}: ${repeatLabel}`}>
            <Repeat {...ICON} className="shrink-0 text-ink-light" />
            <span className="truncate">{repeatLabel}</span>
          </button>
        </div>

        <button type="button" onClick={onOpenDeadline} disabled={postponing} className={chip}>
          <Flag {...ICON} className="shrink-0 text-ink-light" />
          <span className="flex-1">{t('datePicker.deadline')}</span>
          <span className="flex items-center gap-1 text-[12px] text-ink-light">
            {deadlineLabel}
            <ChevronRight size={14} strokeWidth={1.5} aria-hidden="true" />
          </span>
        </button>
      </div>

      <div className="flex h-12 items-center justify-between border-t border-border px-3">
        <button
          type="button"
          onClick={onRemove}
          disabled={postponing}
          className="date-picker-remove h-6 cursor-pointer rounded-xs border-none bg-transparent px-1 text-xs text-ink-light transition-colors duration-(--motion-fast) hover:text-accent-text disabled:cursor-not-allowed"
        >
          {t('datePicker.removeDate')}
        </button>
        <Button variant="primary" size="sm" onClick={onSave} disabled={postponing} className="min-w-16">
          {t('common.save')}
        </Button>
      </div>
    </>
  );
}
