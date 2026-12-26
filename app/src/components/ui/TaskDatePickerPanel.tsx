import { useRef, useState } from 'react';
import type { RecurrenceRule, TaskSchedule } from '../../types/task';
import { fmtISO } from '../../utils/date';
import type { WeekStart } from '../../types/utils';
import { usePreferences } from '../../hooks/usePreferences';
import { useI18n } from '../../i18n/I18nContext';
import { ApiError } from '../../api/transport';
import { DATE_INPUT_EXAMPLES } from '../../utils/dateInputExamples';
import { DateScreen } from './datePicker/DateScreen';
import { TimeScreen } from './datePicker/TimeScreen';
import { RepeatScreen } from './datePicker/RepeatScreen';
import type { DatePickerScreen, TaskDatePickerPanelProps } from '../../types/ui';

const EMPTY: TaskSchedule = {
  dueDate: null,
  dueTime: null,
  deadlineDate: null,
  deadlineTime: null,
  durationMinutes: null,
  recurrenceRule: null,
};

// A time only means something on a date, and a repeat needs a first occurrence.
function normalize(draft: TaskSchedule): TaskSchedule {
  return {
    ...draft,
    dueTime: draft.dueDate ? draft.dueTime : null,
    deadlineTime: draft.deadlineDate ? draft.deadlineTime : null,
    recurrenceRule: draft.dueDate ? draft.recurrenceRule : null,
  };
}

/** The deadline screen starts on a day, so there is one to save. */
function withDeadline(draft: TaskSchedule): TaskSchedule {
  return draft.deadlineDate ? draft : { ...draft, deadlineDate: draft.dueDate ?? fmtISO(new Date()) };
}

export function TaskDatePickerPanel({ value, initialScreen = 'date', onSave, onPostpone, postponeDate, onClose }: TaskDatePickerPanelProps) {
  const { data: prefs } = usePreferences();
  const { locale, t } = useI18n();
  const weekStart: WeekStart = prefs?.weekStart ?? 'sunday';
  const [draft, setDraft] = useState<TaskSchedule>(() => (initialScreen === 'deadline' ? withDeadline(value) : value));
  const [stack, setStack] = useState<DatePickerScreen[]>([initialScreen]);
  const [direction, setDirection] = useState<'forward' | 'back'>('forward');
  const [exampleIndex] = useState(() => Math.floor(Math.random() * DATE_INPUT_EXAMPLES[locale].length));
  const [postponing, setPostponing] = useState(false);
  const [postponeError, setPostponeError] = useState<string | null>(null);
  const screenSnapshot = useRef<TaskSchedule>(value);
  const panelRef = useRef<HTMLDivElement>(null);

  const screen = stack[stack.length - 1];
  const patch = (changes: Partial<TaskSchedule>) => setDraft((d) => ({ ...d, ...changes }));

  const open = (next: DatePickerScreen) => {
    setDirection('forward');
    setStack((s) => [...s, next]);
  };
  const isFirstScreen = stack.length === 1;
  const back = () => {
    if (isFirstScreen) {
      onClose();
      return;
    }
    setDirection('back');
    setStack((s) => s.slice(0, -1));
  };

  const openScheduleScreen = (mode: 'time' | 'deadline') => {
    const today = fmtISO(new Date());
    screenSnapshot.current = draft;
    if (mode === 'time' && !draft.dueDate) patch({ dueDate: today });
    if (mode === 'deadline') setDraft(withDeadline);
    open(mode);
  };

  const applyRepeat = (rule: RecurrenceRule | null) => {
    const next = { ...draft, recurrenceRule: rule, ...(rule && !draft.dueDate ? { dueDate: fmtISO(new Date()) } : {}) };
    if (isFirstScreen) {
      onSave(normalize(next));
      return;
    }
    setDraft(next);
    back();
  };

  const save = () => onSave(normalize(draft));
  // Postpone acts on the saved schedule, so it is offered only while there is nothing unsaved to lose.
  const dirty = JSON.stringify(draft) !== JSON.stringify(value);
  const postpone = async () => {
    if (!onPostpone || postponing) return;
    setPostponing(true);
    setPostponeError(null);
    try {
      await onPostpone();
      if (panelRef.current) onClose();
    } catch (error) {
      if (panelRef.current) {
        setPostponeError(t(error instanceof ApiError && error.code === 'NO_NEXT_OCCURRENCE'
          ? 'datePicker.noNextOccurrence'
          : 'datePicker.postponeFailed'));
        setPostponing(false);
      }
    }
  };

  return (
    <div
      ref={panelRef}
      className="task-date-picker w-[280px] max-w-[calc(100vw-32px)] overflow-hidden text-ink"
      onKeyDown={(e) => {
        if (e.key === 'Escape' && !isFirstScreen) {
          e.stopPropagation();
          back();
        }
      }}
    >
      <div key={stack.length + screen} className={`date-picker-screen date-picker-screen-${direction}`} data-screen={screen}>
        {screen === 'date' && (
          <DateScreen
            draft={draft}
            onChange={patch}
            weekStart={weekStart}
            example={DATE_INPUT_EXAMPLES[locale][exampleIndex]}
            onOpenTime={() => openScheduleScreen('time')}
            onOpenDeadline={() => openScheduleScreen('deadline')}
            onOpenRepeat={() => open('repeat')}
            onQuickDate={(dueDate) => onSave(normalize({ ...draft, dueDate }))}
            onPostpone={onPostpone && !dirty ? () => void postpone() : undefined}
            postponeDate={postponeDate}
            postponing={postponing}
            postponeError={postponeError}
            onSave={save}
            onRemove={() => onSave(EMPTY)}
            onClose={onClose}
          />
        )}
        {(screen === 'time' || screen === 'deadline') && (
          <TimeScreen
            mode={screen}
            draft={draft}
            onChange={patch}
            onBack={back}
            onCancel={() => {
              setDraft(screenSnapshot.current);
              back();
            }}
            onSave={save}
            onClose={onClose}
          />
        )}
        {screen === 'repeat' && (
          <RepeatScreen
            rule={draft.recurrenceRule}
            anchorDate={draft.dueDate}
            weekStart={weekStart}
            onApply={applyRepeat}
            onBack={back}
            onClose={onClose}
          />
        )}
      </div>
    </div>
  );
}
