import { useMemo, useRef, useState, useEffect, useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useReorganize } from '../hooks/useReorganize';
import type { Section as ReorganizeSection } from '../types/hooks';
import { PageHeader } from '../components/PageHeader';
import { CollectionChip } from '../components/ui/Chip';
import { DailyWeekBoard } from '../components/board/DailyWeekBoard';
import { DailyToolbar } from '../components/daily/DailyToolbar';
import { DailyList } from '../components/daily/DailyList';
import {
  DailyPageContextMenu,
  DailyReorganizeConfirm,
  DailyTaskContextMenu,
} from '../components/daily/DailyOverlays';
import { MonthlyView } from '../components/monthly/MonthlyView';
import { fmtISOInTimeZone } from '../utils/date';
import type { TaskIndentMenuContext, TaskListContextMenuHandler } from '../types/taskIndent';
import { useTaskDrag } from '../hooks/useTaskDrag';
import { useTaskVisibilityPreferences } from '../hooks/useTaskVisibilityPreferences';
import { useMidnightTimer } from '../hooks/useMidnightTimer';
import { useDailyTasks } from '../hooks/useDailyTasks';
import { usePreferences } from '../hooks/usePreferences';
import { useDailySync } from '../hooks/useDailySync';
import { useDailyTaskActions } from '../hooks/useDailyTaskActions';
import { useI18n } from '../i18n/I18nContext';
import { fetchCollectionView } from '../api/client';
import { apiToTask, buildSections, dateFromISO, dayLabel, flattenDaily, splitPreviewSections, toReorganizeSections } from '../utils/dailySections';
import { useColumnLimits } from '../hooks/useColumnLimits';
import { useDailyColumns } from '../hooks/useDailyColumns';
import { listDays } from '../utils/dailyListDays';
import { useCompletedLast } from '../hooks/useCompletedLast';
import { useDailyMoveActions } from '../hooks/useDailyMoveActions';
import { useDailyView } from '../hooks/useDailyView';
import type { ApiDailyView, DaySection } from '../types/daily';
import type { ViewLayout } from '../types/view';
import type { Task } from '../types/task';
import { isNativeContextMenu } from '../utils/contextMenu';
import { isTempId } from '../utils/taskRows';
export function DailyPage({ layout }: { layout: ViewLayout }) {
  const { locale, t } = useI18n();
  const qc = useQueryClient();
  const [sections, setSections] = useState<DaySection[]>([]);
  const [contextMenu, setContextMenu] = useState<TaskIndentMenuContext | null>(null);
  const [pageContextMenu, setPageContextMenu] = useState<{ x: number; y: number } | null>(null);
  const inputRef = useRef<HTMLDivElement>(null);
  const todaySectionRef = useRef<HTMLDivElement>(null);

  const { data: prefs } = usePreferences();

  const [now, setNow] = useState(() => new Date());
  const todayKey = useMemo(() => fmtISOInTimeZone(now, prefs?.timeZone), [now, prefs?.timeZone]);
  const view = useDailyView(layout, prefs, todayKey);
  const completedLast = useCompletedLast(layout);
  const monthLog = layout === 'list' && view.range === 'month';

  const dateFormat = prefs?.dateFormat ?? 'MMM DD ddd';
  const weekStart = prefs?.weekStart ?? 'sunday';
  // A List that includes today asks only from today on: earlier days arrive as overdue, in their own day.
  const fetchFrom = layout === 'list' && !monthLog && view.includesToday ? todayKey : view.from;
  const columnLimits = useColumnLimits(`${fetchFrom}:${view.to}`, layout === 'columns' ? 'day' : null);
  const { data: daily, isError: dailyFailed, refresh: refreshDaily } = useDailyTasks(fetchFrom, view.to, columnLimits.query);

  const toSections = useCallback(
    (response: ApiDailyView, unsaved: Task[] = []) =>
      buildSections([...flattenDaily(response).map(apiToTask), ...unsaved], locale, todayKey, dateFormat),
    [locale, todayKey, dateFormat],
  );

  // Rebuilt when preferences (locale/dateFormat) arrive after the data, so the
  // labels settle without another round trip. Local edits live in `sections`
  // until the next response replaces them, except a row that is still being typed.
  useEffect(() => {
    if (daily) setSections((prev) => toSections(daily, prev.flatMap(({ tasks }) => tasks).filter(({ id }) => isTempId(id))));
    else if (dailyFailed) setSections(buildSections([], locale, todayKey, dateFormat));
  }, [daily, dailyFailed, toSections, locale, todayKey, dateFormat]);

  // Convert DaySection[] to ReorganizeSection[] for useReorganize hook
  const reorganizeSections = useMemo<ReorganizeSection[] | null>(
    () => toReorganizeSections(sections, todayKey),
    [sections, todayKey],
  );

  const formatReorganizeLabel = useCallback(
    (dateStr: string) => dayLabel(dateFromISO(dateStr), locale, prefs?.dateFormat),
    [locale, prefs?.dateFormat],
  );

  const reorg = useReorganize(
    todayKey,
    reorganizeSections,
    undefined,
    undefined,
    formatReorganizeLabel,
    refreshDaily,
  );

  const handleToday = useCallback(() => {
    todaySectionRef.current?.scrollIntoView({
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
      block: 'start',
    });
  }, []);

  // Dropping the anchor makes the range follow today again.
  const goToToday = useCallback(() => {
    view.today();
    handleToday();
  }, [view, handleToday]);

  useMidnightTimer(
    useCallback(() => {
      setNow(new Date());
      refreshDaily();
      handleToday();
    }, [refreshDaily, handleToday]),
    prefs?.timeZone,
  );

  const { setHideCompletedTasks, setShowNotes } = useTaskVisibilityPreferences(prefs, refreshDaily);

  useDailySync({
    locale,
    todayKey,
    prefs,
    refreshDaily,
    setSections,
    paged: layout === 'columns',
  });

  // Drag handling is lifted above the individual TaskLists so a task can move
  // between rendered dates. The sections are a presentation of one flat list, so
  // the hook works on that list and the sections are rebuilt from the result -
  // which also drops an overdue section once its last task leaves, while
  // buildSections keeps Today rendered even when empty.
  const allTasks = useMemo(() => sections.flatMap((s) => s.tasks), [sections]);
  const menuTask = allTasks.find((task) => task.id === contextMenu?.taskId);
  const { data: menuCollection, isLoading: menuLoading } = useQuery({
    queryKey: ['collection', menuTask?.collectionId],
    queryFn: () => fetchCollectionView(menuTask!.collectionId!),
    enabled: Boolean(contextMenu && menuTask?.collectionId),
  });
  const setAllTasks = useCallback(
    (updater: (prev: Task[]) => Task[]) => {
      setSections((prev) => buildSections(updater(prev.flatMap((s) => s.tasks)), locale, todayKey, dateFormat));
    },
    [locale, todayKey, dateFormat],
  );

  const {
    editingId,
    setSelectedId,
    indentError,
    setIndentError,
    handleToggle,
    handleStartEdit,
    handleEditCommit,
    handleEditCancel,
    handleSetSchedule,
    handleDelete,
    handleAddBelow,
    handleAddAbove,
    handleConvertType,
    handleIndent,
    handleAdd,
    handleCreateRow,
    handleBoardCreate,
    handleAddTodayKeyDown,
  } = useDailyTaskActions({
    todayKey,
    prefs,
    sections,
    setSections,
    setAllTasks,
    refreshDaily,
  });

  const { activeDragId } = useTaskDrag({
    tasks: allTasks,
    setTasks: setAllTasks,
    scope: { kind: 'day', dueDate: todayKey },
    completedLast,
    onError: () => {
      setIndentError(true);
      refreshDaily();
    },
    // Daily spans every collection, so a move here can reorder a list Inbox or a
    // Collection page is caching.
    onMoved: (input) => {
      if (input.dueDate) columnLimits.grow(`day:${input.dueDate}`);
      qc.invalidateQueries({ queryKey: ['inbox'] });
      qc.invalidateQueries({ queryKey: ['collection'] });
    },
  });

  // Daily spans collections, so each row states which one it belongs to.
  const renderBadge = useCallback((task: Task) => {
    if (!task.collectionName || task.collectionIsInbox) return null;
    return <CollectionChip name={task.collectionName} color={task.collectionColor} section={task.sectionName} />;
  }, []);

  const handleRightClick: TaskListContextMenuHandler = useCallback(
    (id, position, visibleTasks, scope, listCompletedLast) => {
      setSelectedId(id);
      setContextMenu({ taskId: id, position, visibleTasks, scope, completedLast: listCompletedLast });
    },
    [setSelectedId],
  );

  const { collections, handleAssignCollection, handleMoveStatus } = useDailyMoveActions({
    menuOpen: contextMenu !== null, allTasks, setAllTasks, refreshDaily,
  });

  // Keep redistributed future dates visible even when they extend past this week.
  const preview = useMemo(
    () => (reorg.state === 'preview' ? splitPreviewSections(reorg.previewSections ?? [], todayKey) : null),
    [reorg.state, reorg.previewSections, todayKey],
  );

  const { past: pastDays, future: futureDays, browsed: browsedDays } = useMemo(
    () =>
      listDays({
        sections,
        from: view.from,
        to: view.to,
        todayKey,
        hideEmptyDays: view.hideEmptyDays,
        preview: reorg.state === 'preview',
        locale,
        dateFormat,
      }),
    [sections, view.from, view.to, view.hideEmptyDays, todayKey, reorg.state, locale, dateFormat],
  );

  const columns = useDailyColumns({
    daily,
    from: fetchFrom,
    to: view.to,
    paged: layout === 'columns',
    limits: columnLimits,
    sections,
    setSections,
    toSections,
    todayKey,
    createCard: handleBoardCreate,
    commitEdit: handleEditCommit,
    refreshDaily,
    reorg,
  });
  const onReorganize = reorg.showButton && reorg.state !== 'preview' ? columns.organize : undefined;
  const taskListProps = {
    activeDragId,
    editingId,
    completedLast,
    renderBadge,
    onStartEdit: handleStartEdit,
    onCreateRow: handleCreateRow,
    onEditCommit: handleEditCommit,
    onEditCancel: handleEditCancel,
    onDelete: handleDelete,
    onAddBelow: handleAddBelow,
    onIndent: handleIndent,
    onConvertType: handleConvertType,
    onRightClick: handleRightClick,
  };

  return (
    <div
      className="daily-page relative w-full cursor-text"
      onClick={(e) => {
        if ((e.target as HTMLElement).closest('input, [contenteditable], button, [role="button"]')) return;
        inputRef.current?.focus();
      }}
      onContextMenu={(event) => {
        if (isNativeContextMenu(event)) return;
        if (
          (event.target as HTMLElement).closest(
            'input, [contenteditable], button, [role="button"], [data-task-id], [data-card-id]',
          )
        ) {
          return;
        }
        event.preventDefault();
        setPageContextMenu({ x: event.clientX, y: event.clientY });
      }}
    >
      <PageHeader
        title={t('page.daily')}
        actions={
          <DailyToolbar
            view={view}
            todayKey={todayKey}
            weekStart={weekStart}
            onToday={goToToday}
            onReorganize={onReorganize}
          />
        }
        afterTitle={
          <DailyReorganizeConfirm
            isVisible={reorg.state === 'preview'}
            onConfirm={reorg.confirmReorganize}
            onCancel={columns.cancelOrganize}
          />
        }
      />

      <DailyPageContextMenu
        position={pageContextMenu}
        layout={layout}
        view={view}
        hideCompletedTasks={prefs?.hideCompletedTasks ?? false}
        showNotes={prefs?.showNotes ?? true}
        onClose={() => setPageContextMenu(null)}
        onSetHideCompletedTasks={setHideCompletedTasks}
        onSetShowNotes={setShowNotes}
      />

      {monthLog ? (
        <div>
          <div className="h-6" />
          <MonthlyView
            tasks={allTasks}
            onToggle={handleToggle}
            onTaskContextMenu={handleRightClick}
            visibleMonth={{ year: dateFromISO(view.from).getFullYear(), month: dateFromISO(view.from).getMonth() }}
            hideSelector
          />
        </div>
      ) : layout === 'columns' ? (
        <DailyWeekBoard
          tasks={allTasks}
          from={view.from}
          to={view.to}
          todayKey={todayKey}
          dateFormat={dateFormat}
          onToggle={handleToggle}
          onCreate={columns.createInColumn}
          onOrganize={onReorganize}
          columnTotals={daily?.columnTotals}
          onLoadMore={columnLimits.loadMore}
          presentation={view.style === 'cards' ? 'kanban' : 'kanban-list'}
          taskListProps={{ ...taskListProps, onEditCommit: columns.editInColumn }}
        />
      ) : (
        <DailyList
          pastSections={pastDays}
          futureSections={preview?.future ?? browsedDays ?? futureDays}
          currentSections={preview?.current ?? (browsedDays ? [] : sections.filter((section) => section.key <= todayKey))}
          todayKey={todayKey}
          isPreview={preview !== null}
          todaySectionRef={todaySectionRef}
          inputRef={inputRef}
          onAdd={handleAdd}
          onAddTodayKeyDown={handleAddTodayKeyDown}
          onTaskToggle={handleToggle}
          onReorganize={onReorganize}
          taskListProps={taskListProps}
        />
      )}

      {indentError && (
        <div role="alert" className="text-danger-text text-sm mt-6">
          {t('task.moveFailed')}
        </div>
      )}
      <DailyTaskContextMenu
        contextMenu={menuLoading ? null : contextMenu}
        menuTask={menuTask}
        statuses={menuCollection?.statuses ?? []}
        completionStatusId={menuCollection?.completionStatusId ?? null}
        collections={collections}
        onClose={() => setContextMenu(null)}
        onToggle={handleToggle}
        onMoveStatus={handleMoveStatus}
        onSetSchedule={handleSetSchedule}
        onAssignCollection={handleAssignCollection}
        onAddAbove={handleAddAbove}
        onAddBelow={handleAddBelow}
        onIndent={handleIndent}
        onDelete={handleDelete}
      />
    </div>
  );
}
