import { useMemo, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { CollectionsSidebarToggle } from '../components/collections/CollectionsSidebarToggle';
import { PlannerIcon } from '../components/nav/navIcons';
import { NAV_ITEMS } from '../components/nav/navItems';
import { TopBarItem } from '../components/nav/TopBarItem';
import { MonthlyCalendarSpecimen } from '../components/monthly/MonthlyCalendarSpecimen';
import { MonthSelector } from '../components/monthly/MonthSelector';
import { DatePickerSpecimen } from '../components/monthly/DatePickerSpecimen';
import { WeekSelector } from '../components/board/WeekSelector';
import { startOfDay } from '../utils/date';
import { HabitSpecimen } from '../components/habits/HabitSpecimen';
import { Chip, CollectionChip } from '../components/ui/Chip';
import { StatusPill } from '../components/ui/StatusPill';
import { PriorityDot } from '../components/ui/PriorityDot';
import { ViewMenu } from '../components/toolbar/ViewMenu';
import { DateNav } from '../components/toolbar/DateNav';
import { TaskRowSpecimen } from '../components/ui/TaskRowSpecimen';
import { ContextMenuDemo } from '../components/styleguide/ContextMenuDemo';
import type { ContextMenuItem } from '../types/contextMenu';
import { Briefcase, Calendar as CalendarIcon, Tag, ArrowUp, ArrowDown } from 'lucide-react';
import { usePreferences } from '../hooks/usePreferences';
import { BoardCard } from '../components/board/BoardCard';
import { UpdateToastBanner } from '../components/UpdateToast';
import { OfflineIndicatorBanner } from '../components/OfflineIndicator';
import { ThemePalettes } from '../components/styleguide/ThemePalettes';
import { StyleguideCard as Card } from '../components/styleguide/StyleguideCard';
import { StyleguideControls } from '../components/styleguide/StyleguideControls';

const COLLECTIONS = [
  { name: 'dev', color: '#7dbfb2' },
  { name: 'planner', color: '#d7db96' },
  { name: 'health', color: '#cbd376' },
  { name: 'senac', color: '#b97a3a' },
  { name: 'sociopata', color: '#c98079' },
];

const SPACING = [4, 8, 16, 24, 32, 48];
const RADII = [4, 6, 8, 12, 16];
const MOTION = [
  { ms: '150ms', label: 'Fast' },
  { ms: '200ms', label: 'Default' },
  { ms: '300ms', label: 'Smooth' },
];

export function StyleguidePage() {
  const { data: preferences } = usePreferences();
  const weekStart = preferences?.weekStart ?? 'sunday';
  const [dailyWeekAnchor, setDailyWeekAnchor] = useState(() => startOfDay(new Date()));

  const [selectedMonth, setSelectedMonth] = useState(() => {
    const today = new Date();
    return { year: today.getFullYear(), month: today.getMonth() };
  });

  const contextMenuItems: ContextMenuItem[] = useMemo(() => [
    { type: 'item', label: 'Date', disabled: true, icon: <CalendarIcon size={14} /> },
    { type: 'item', label: 'Priority', disabled: true, icon: <Tag size={14} /> },
    {
      type: 'item',
      label: 'Collection',
      icon: <Briefcase size={14} />,
      submenu: [
        { type: 'item', label: 'No collection', onClick: () => console.log('No collection') },
        { type: 'separator' },
        ...COLLECTIONS.map(p => ({
          type: 'item' as const,
          label: p.name,
          icon: <span className="w-1.75 h-1.75 rounded-full" style={{ backgroundColor: p.color }} />,
          onClick: () => console.log(`Selected ${p.name}`)
        }))
      ]
    },
    { type: 'separator' },
    { type: 'item', label: 'Add above', icon: <ArrowUp size={14} /> },
    { type: 'item', label: 'Add below', icon: <ArrowDown size={14} /> },
    { type: 'separator' },
    { type: 'item', label: 'Delete', destructive: true, icon: <Trash2 size={14} /> }
  ], []);

  return (
    <div className="pb-24 text-ink">
      <header className="page-header-copy sticky-page-header">
        <CollectionsSidebarToggle placement="header" />
        <div className="page-header-copy-text">
          <h1 className="m-0 h-6 p-0 text-lg leading-6 font-semibold text-ink">Styleguide</h1>
        </div>
      </header>

      <div className="h-6" />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* Color Palette */}
        <Card title="Colors" span>
          <ThemePalettes />
        </Card>

        <StyleguideControls />

        {/* Chips & Tags */}
        <Card title="Chips & Tags">
          <div className="flex flex-col gap-4">
            <div>
              <span className="text-[10px] text-ink-light uppercase tracking-widest block mb-2">Tag chips</span>
              <div className="flex flex-wrap gap-2 items-center">
                <Chip># ai</Chip>
                <Chip># tech</Chip>
                <Chip># dev</Chip>
              </div>
            </div>
            <div>
              <span className="text-[10px] text-ink-light uppercase tracking-widest block mb-2">Collection chips</span>
              <div className="flex flex-wrap gap-2 items-center">
                {COLLECTIONS.map((p) => (
                  <CollectionChip key={p.name} name={p.name} color={p.color} />
                ))}
              </div>
            </div>
            <div>
              <span className="text-[10px] text-ink-light uppercase tracking-widest block mb-2">Status</span>
              <div className="flex flex-wrap gap-2 items-center">
                <StatusPill status="open" />
                <StatusPill status="in_progress" />
                <StatusPill status="done" />
                <StatusPill status="blocked" />
              </div>
            </div>
            <div>
              <span className="text-[10px] text-ink-light uppercase tracking-widest block mb-2">Priorities</span>
              <div className="flex flex-wrap gap-4 items-center">
                <PriorityDot priority={1} showLabel />
                <PriorityDot priority={2} showLabel />
                <PriorityDot priority={3} showLabel />
                <PriorityDot priority={4} showLabel />
                <PriorityDot showLabel />
              </div>
            </div>
          </div>
        </Card>

        <Card title="Navigation" span>
          <div className="topbar" data-nav-style="icon-left">
            <div className="topbar-brand"><PlannerIcon width={16} height={16} /><span className="topbar-brand-name">Bullet<b>Planner</b></span></div>
            <nav className="topbar-nav" aria-label="Navigation specimen">
              {NAV_ITEMS.map((item) => <TopBarItem key={item.to} item={item} />)}
            </nav>
          </div>
        </Card>

        {/* Toolbar / View Options */}
        <Card title="Page toolbar" span>
          <div className="page-toolbar">
            <DateNav from="2026-11-13" to="2026-11-15" today="2026-11-14" weekStart="sunday" onPrevious={() => {}} onNext={() => {}} onToday={() => {}} onPick={() => {}} />
            <span className="page-toolbar-divider" aria-hidden="true" />
            <ViewMenu layouts={['list', 'columns']} layout="columns" onLayoutChange={() => {}} style="cards" onStyleChange={() => {}} range="d3" onRangeChange={() => {}} />
          </div>
        </Card>

        {/* Task Rows */}
        <Card title="Task Rows" span>
          <div className="flex flex-col gap-1">
            <TaskRowSpecimen priority={1} title="Review quarterly editorial plan" tags={['editorial', 'planner']} date="Jul 10" flagged />
            <TaskRowSpecimen priority={2} title="Draft weekly entry in Lora serif" tags={['writing']} date="Jul 12" />
            <TaskRowSpecimen priority={3} title="Implement interactive habit grid" tags={['dev']} date="Jun 17" selected />
            <TaskRowSpecimen priority={4} title="Configure cross-out styles for tests" tags={['dev']} date="Jun 09" completed />
          </div>
        </Card>

        {/* Board Card */}
        <Card title="Board Card">
          <div className="w-72">
            <BoardCard
              task={{
                id: 'board-card-specimen',
                title: 'Review the board interaction notes',
                description: 'Keep the paper texture visible through every surface.',
                priority: 2,
                collectionId: 'styleguide',
                dueDate: '2026-08-14',
                isCompleted: false,
                orderValue: 1000,
                depth: 0,
                type: 'task',
                labels: [
                  { id: 'label-design', name: 'design', color: '#c98079' },
                  { id: 'label-review', name: 'review', color: '#8ca46a' },
                ],
              }}
              subtasks={[
                {
                  id: 'board-card-subtask-1',
                  title: 'Check spacing',
                  priority: 4,
                  collectionId: 'styleguide',
                  parentTaskId: 'board-card-specimen',
                  isCompleted: true,
                  orderValue: 1000,
                  depth: 0,
                  type: 'task',
                },
                {
                  id: 'board-card-subtask-2',
                  title: 'Verify contrast',
                  priority: 4,
                  collectionId: 'styleguide',
                  parentTaskId: 'board-card-specimen',
                  isCompleted: false,
                  orderValue: 2000,
                  depth: 0,
                  type: 'task',
                },
              ]}
            />
          </div>
        </Card>

        {/* Calendar & Monthly */}
        <Card title="Calendar & Monthly">
          <MonthlyCalendarSpecimen compact weekStart={weekStart} />
          <div className="flex flex-col gap-3 mt-6">
            <p className="text-[10px] tracking-[0.08em] uppercase text-ink-light font-medium">Daily tab calendar</p>
            <WeekSelector
              weekAnchor={dailyWeekAnchor}
              today={startOfDay(new Date())}
              weekStart={weekStart}
              onWeekChange={setDailyWeekAnchor}
              onToday={() => setDailyWeekAnchor(startOfDay(new Date()))}
              defaultOpen
            />
          </div>
        </Card>

        {/* Month Selector */}
        <Card title="Month Selector" span>
          <MonthSelector
            year={selectedMonth.year}
            month={selectedMonth.month}
            onChange={(year, month) => setSelectedMonth({ year, month })}
          />
        </Card>

        {/* Habit */}
        <Card title="Habit" span>
          <HabitSpecimen weekStart={weekStart} />
        </Card>
        {/* Calendar */}
        <Card title="Calendar">
          <DatePickerSpecimen weekStart={weekStart} />
        </Card>

        {/* Essential Tokens */}
        <Card title="Essential Tokens" span>
          <div className="flex flex-col gap-5">
            <TokenRow label="Spacing">
              <div className="flex flex-col gap-3">
                {SPACING.map((s) => (
                  <div key={s} className="flex items-center gap-4">
                    <div className="flex items-center" style={{ gap: `${s}px` }}>
                      <span className="block w-1.75 h-1.75 rounded-[2px] bg-border-subtle" aria-hidden="true" />
                      <span className="block w-1.75 h-1.75 rounded-[2px] bg-border-subtle" aria-hidden="true" />
                    </div>
                    <span className="text-[9px] text-ink-light font-mono leading-none">{s}px</span>
                  </div>
                ))}
              </div>
            </TokenRow>

            <TokenRow label="Radius">
              <div className="flex items-end gap-2">
                {RADII.map((r) => (
                  <div key={r} className="flex flex-col items-center gap-1">
                    <span className="w-7 h-7 border border-border bg-border-subtle/40" style={{ borderRadius: r }} />
                    <span className="text-[9px] text-ink-light font-mono">{r}</span>
                  </div>
                ))}
              </div>
            </TokenRow>

            <TokenRow label="Borders">
              <div className="flex flex-col gap-2">
                <span className="w-full border-t border-border" />
                <span className="text-[10px] text-ink-light font-mono">1px · #E5E1D8</span>
              </div>
            </TokenRow>

            <TokenRow label="Shadows">
              <div className="flex gap-3">
                <div className="flex flex-col items-center gap-1">
                  <span className="w-10 h-10 rounded-sm bg-cream border border-border shadow-subtle" />
                  <span className="text-[9px] text-ink-light">Subtle</span>
                </div>
                <div className="flex flex-col items-center gap-1">
                  <span className="w-10 h-10 rounded-sm bg-cream border border-border shadow-medium" />
                  <span className="text-[9px] text-ink-light">Medium</span>
                </div>
              </div>
            </TokenRow>

            <TokenRow label="Motion">
              <div className="flex flex-wrap gap-6">
                {MOTION.map(({ ms, label }) => (
                  <div key={ms} className="flex items-center gap-2">
                    <span className="text-sm text-ink">{ms}</span>
                    <span className="text-xs text-ink-light">{label}</span>
                  </div>
                ))}
              </div>
            </TokenRow>
          </div>
        </Card>

        <Card title="Indicators" span>
          <div className="flex flex-col gap-6">
            <TokenRow label="Update available">
              <div className="flex">
                <UpdateToastBanner
                  message="New version available"
                  refreshLabel="Refresh"
                  onRefresh={() => window.location.reload()}
                />
              </div>
            </TokenRow>
            <TokenRow label="Offline">
              <div className="flex">
                <OfflineIndicatorBanner />
              </div>
            </TokenRow>
          </div>
        </Card>

        {/* Context Menu */}
        <Card title="Context Menu">
          <div className="flex flex-col gap-4">
            <p className="text-[13px] text-ink-light leading-5">
              Right-click the area below to test the context menu, or view the static specimens.
            </p>
            <ContextMenuDemo items={contextMenuItems} />
          </div>
        </Card>
      </div>
    </div>
  );
}

function TokenRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-1 gap-2">
      <span className="text-[10px] text-ink-light uppercase tracking-widest block">{label}</span>
      {children}
    </div>
  );
}
