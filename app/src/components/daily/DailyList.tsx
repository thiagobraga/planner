import { ArrowUpDown } from 'lucide-react';
import { TaskAddInput } from '../TaskAddInput';
import { TaskList } from '../TaskList';
import { Button } from '../ui/Button';
import { useI18n } from '../../i18n/I18nContext';
import type { DailyListProps, DaySection } from '../../types/daily';

const HEADING_STYLE = { lineHeight: 'var(--task-line-height, 24px)' };
const HEADING_CLASS = 'text-[11px] tracking-[0.08em] uppercase text-ink-light h-6 m-0 font-semibold';

export function DailyList({
  pastSections,
  futureSections,
  currentSections,
  todayKey,
  isPreview,
  todaySectionRef,
  inputRef,
  onAdd,
  onAddTodayKeyDown,
  onTaskToggle,
  onReorganize,
  taskListProps,
}: DailyListProps) {
  const { t } = useI18n();

  const todaySection = currentSections.filter((section) => section.key === todayKey);
  const pastKeys = new Set(pastSections.map((section) => section.key));
  const migrateTasks = currentSections
    .filter((section) => section.key !== todayKey && !pastKeys.has(section.key))
    .flatMap((section) => section.tasks)
    .filter((task) => !task.isCompleted);

  const renderCurrent = (sections: typeof currentSections) =>
    sections.map((section) => {
        const isToday = section.key === todayKey;
        return (
          <div
            key={section.key}
            ref={isToday ? todaySectionRef : undefined}
            data-day-date={section.key}
            className={`mt-6 ${isToday ? 'scroll-mt-24' : ''}`}
          >
            <div style={HEADING_STYLE} className={HEADING_CLASS}>
              {section.label}
              {isToday && <> · <span className="text-today">{t('page.today')}</span></>}
            </div>

            <TaskList
              tasks={section.tasks}
              containerId={`day:${section.key}`}
              dayDate={section.key}
              dimNotes={section.key < todayKey}
              hideDueDate
              onTaskToggle={onTaskToggle}
              {...taskListProps}
            />

            {isToday && (
              <TaskAddInput
                inputRef={inputRef}
                onCreate={(submission) => onAdd(section.key, submission)}
                onKeyDown={onAddTodayKeyDown}
              />
            )}
          </div>
        );
      });

  const renderDay = (section: DaySection, isPast: boolean) => (
    <div key={`${isPast ? 'past' : 'upcoming'}-${section.key}`} data-day-date={section.key} className="mt-6">
      <div style={HEADING_STYLE} className={HEADING_CLASS}>
        {section.label}
      </div>

      <TaskList
        tasks={section.tasks}
        containerId={`day:${section.key}`}
        dayDate={section.key}
        dimNotes={isPast}
        hideDueDate
        onTaskToggle={onTaskToggle}
        {...taskListProps}
      />

      {!isPreview && <TaskAddInput onCreate={(submission) => onAdd(section.key, submission)} />}
    </div>
  );

  return (
    <div>
      {pastSections.map((section) => renderDay(section, true))}

      {renderCurrent(todaySection)}

      {futureSections.map((section) => renderDay(section, false))}

      {migrateTasks.length > 0 && (
        <div data-day-date="migrate" className="mt-6">
          <div className="flex items-center justify-between gap-2 h-6">
            <div style={HEADING_STYLE} className={HEADING_CLASS}>{t('board.migrate')}</div>
            {onReorganize && (
              <Button variant="secondary" size="xs" className="!gap-1" onClick={onReorganize}>
                <ArrowUpDown size={12} strokeWidth={1.8} aria-hidden="true" />
                {t('reorganize.button')}
              </Button>
            )}
          </div>
          <TaskList
            tasks={migrateTasks}
            containerId="migrate"
            groupNestingByDueDate
            dimNotes
            onTaskToggle={onTaskToggle}
            {...taskListProps}
          />
        </div>
      )}
    </div>
  );
}
