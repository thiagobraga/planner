import { MOBILE_TOOLBAR_SLOT_ID } from './toolbar/PageToolbar';
import { useFullWidth } from '../hooks/useFullWidth';
import { runPageShortcut } from '../stores/pageShortcutsStore';
import { useState, useEffect, useLayoutEffect, useCallback, useRef } from 'react';
import { useCheckboxStore } from '../stores/checkboxStore';
import { Outlet, useNavigate, useLocation } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { TopBar } from './nav/TopBar';
import { PullToRefresh } from './PullToRefresh';
import { QuickAdd } from './QuickAdd';
import { SearchOverlay } from './SearchOverlay';
import { Button } from './ui/Button';
import { matchKey, createMatcherState, DEFAULT_BINDINGS } from '../hooks/shortcuts';
import type { MatcherState } from '../types/hooks';
import { matchSequence, createSequenceState } from '../hooks/keySequence';
import type { SequenceState } from '../types/keySequence';
import { useSync } from '../hooks/useSync';
import { CUSTOM_FIELDS_KEY } from '../api/detailKeys';
import { invalidateCommentQueries } from '../utils/commentSync';
import { fetchPreferences } from '../api/client';
import { createTaskFromDraft } from '../api/naturalInputCreate';
import type { Preferences } from '../types/api';
import type { QuickAddProps } from '../types/widgets';
import { ensureFontLoaded } from '../utils/fontLoader';
import type { FontOption } from '../types/utils';
import { BACKGROUND_CACHE_KEY, updateDocumentThemeColor } from '../utils/theme';
import { useResolvedTheme } from '../hooks/useResolvedTheme';
import type { BackgroundPreference } from '../types/theme';
import { PlannerDragProvider } from '../contexts/PlannerDragContext';
import { DateDisplayContext } from '../contexts/DateDisplayContext';
import { useScrollbarWidth } from '../hooks/useScrollbarWidth';
import { useI18n } from '../i18n/I18nContext';
import { useVersionCheck } from '../hooks/useVersionCheck';
import { useTaskSelectionStore } from '../stores/taskSelectionStore';
import { useDebugStore } from '../stores/debugStore';
import { AgentNotice } from './AgentNotice';
import { describeAgentChange } from '../utils/agentNotice';
import { TaskDetailHost } from './detail/TaskDetailHost';
import { cancelPendingOpen, closeTaskDetails } from '../stores/taskDetailStore';

const DEBUG_SEQUENCE = 'wasd';
const BACKGROUND_PREFERENCES: readonly BackgroundPreference[] = ['beige', 'white', 'dark', 'nord-light', 'nord-dark', 'system'];

/** Last saved background, so a reload paints the right palette before preferences load. */
function cachedBackground(): BackgroundPreference {
  try {
    const value = localStorage.getItem(BACKGROUND_CACHE_KEY);
    return BACKGROUND_PREFERENCES.find((option) => option === value) ?? 'beige';
  } catch {
    return 'beige';
  }
}

const FONT_CLASSES: Record<FontOption, string> = {
  lora: 'font-journal',
  playpen: 'font-playpen',
  hubballi: 'font-hubballi',
};

export function AppShell() {
  useScrollbarWidth();
  const { setLocale, t } = useI18n();
  const updateAvailable = useVersionCheck();
  const navigate = useNavigate();
  const location = useLocation();
  const qc = useQueryClient();
  const { data: preferences, isPending: preferencesLoading } = useQuery({
    queryKey: ['preferences'],
    queryFn: fetchPreferences,
    retry: 2,
  });

  const [agentNotice, setAgentNotice] = useState<string | null>(null);
  const clearAgentNotice = useCallback(() => setAgentNotice(null), []);
  const agentNoticesOn = preferences?.agentChangeNotices ?? false;
  const showCheckboxes = preferences?.showCheckboxes ?? false;
  const dateDisplayFormat = preferences?.dateDisplayFormat ?? 'numeric';
  useEffect(() => {
    useCheckboxStore.setState({ enabled: showCheckboxes });
  }, [showCheckboxes]);

  useSync(useCallback((event) => {
    if (event.actor) {
      qc.invalidateQueries({ queryKey: ['activity'] });
      qc.invalidateQueries({ queryKey: ['api-tokens'] });
      const message = agentNoticesOn ? describeAgentChange(event, t) : null;
      if (message) setAgentNotice(message);
    }
    if (event.entityType === 'collection') {
      qc.invalidateQueries({ queryKey: ['collections'] });
      qc.invalidateQueries({ queryKey: ['collection'] });
    } else if (event.entityType === 'status' || event.entityType === 'label' || event.entityType === 'custom_field') {
      qc.invalidateQueries({ queryKey: ['collection'] });
      qc.invalidateQueries({ queryKey: ['inbox'] });
      qc.invalidateQueries({ queryKey: ['today'] });
      qc.invalidateQueries({ queryKey: ['upcoming'] });
      if (event.entityType === 'custom_field') {
        qc.invalidateQueries({ queryKey: ['daily'] });
        qc.invalidateQueries({ queryKey: CUSTOM_FIELDS_KEY });
      }
    } else if (event.entityType === 'preferences') {
      if (event.payload && typeof event.payload === 'object') {
        qc.setQueryData<Preferences>(['preferences'], event.payload as Preferences);
      } else {
        qc.invalidateQueries({ queryKey: ['preferences'] });
      }
      qc.invalidateQueries({ queryKey: ['inbox'] });
      qc.invalidateQueries({ queryKey: ['collection'] });
    } else if (event.entityType === 'comment') {
      void invalidateCommentQueries(qc, event);
    } else if (event.entityType === 'task' && event.eventType === 'updated') {
      // A document save arrives as a task update; lists refresh in their pages.
      void qc.invalidateQueries({ queryKey: ['document', event.entityId] });
    } else if (event.entityType === 'task' && event.eventType === 'deleted') {
      qc.removeQueries({ queryKey: ['document', event.entityId] });
    }
  }, [qc, agentNoticesOn, t]));
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const theme = useResolvedTheme(preferences?.background ?? cachedBackground());

  useEffect(() => {
    if (preferences?.font) {
      ensureFontLoaded(preferences.font);
    }
  }, [preferences?.font]);

  // On <body>, not the shell: menus, selects and pickers render in portals
  // outside the shell and would otherwise fall back to the default font.
  const fontClass = FONT_CLASSES[preferences?.font ?? 'lora'];
  useLayoutEffect(() => {
    document.body.classList.add(fontClass);
    return () => document.body.classList.remove(fontClass);
  }, [fontClass]);

  useEffect(() => {
    if (preferences?.locale) {
      setLocale(preferences.locale);
    }
  }, [preferences?.locale, setLocale]);

  // Layout effect so the palette is on <html> before the first paint; only
  // reset back to default beige on unmount so theme switches do not flash beige.
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme;
    updateDocumentThemeColor(theme);
  }, [theme]);

  useLayoutEffect(() => {
    return () => {
      delete document.documentElement.dataset.theme;
      updateDocumentThemeColor('beige');
    };
  }, []);

  useEffect(() => {
    if (!preferences?.background) return;
    try {
      localStorage.setItem(BACKGROUND_CACHE_KEY, preferences.background);
    } catch {
      // Storage can be unavailable (private mode); the cache only avoids a flash.
    }
  }, [preferences?.background]);

  const matcherStateRef = useRef<MatcherState>(createMatcherState());
  const sequenceStateRef = useRef<SequenceState>(createSequenceState());

  const { toggleFullWidth } = useFullWidth();

  const isTextInputFocused = useCallback(() => {
    const el = document.activeElement;
    if (!el) return false;
    const tag = el.tagName.toLowerCase();
    return ['input', 'textarea', 'select', 'button', 'a'].includes(tag)
      || (el as HTMLElement).isContentEditable
      || Boolean((el as HTMLElement).closest('[role=menu], [role=dialog]'));
  }, []);

  const handleAction = useCallback(
    (action: string | null, consumed = false) => {
      if (!action) return;
      switch (action) {
        case 'quickAdd:open':
          setQuickAddOpen(true);
          break;
        case 'search:focus':
          setSearchOpen(true);
          break;
        case 'help:open':
          setHelpOpen((v) => !v);
          break;
        case 'dialog:close': {
          // The active overlay closes first; the detail panel and selection only when nothing else did.
          const hasOtherOverlay = Boolean(document.querySelector('[role="dialog"]:not(.detail-panel), [role="menu"]'));
          if (!consumed && !quickAddOpen && !searchOpen && !helpOpen && !hasOtherOverlay) {
            useTaskSelectionStore.getState().clearSelection();
            closeTaskDetails();
          }
          setQuickAddOpen(false);
          setSearchOpen(false);
          setHelpOpen(false);
          break;
        }
        case 'navigate:inbox':
          navigate('/inbox');
          break;
        case 'navigate:daily':
          navigate('/daily');
          break;
        case 'navigate:habits':
          navigate('/habits');
          break;
        case 'navigate:settings':
          navigate('/settings');
          break;
        case 'view:fullWidth':
          toggleFullWidth();
          break;
        default:
          if (action.startsWith('view:')) runPageShortcut(action);
      }
    },
    [navigate, toggleFullWidth, quickAddOpen, searchOpen, helpOpen],
  );

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const consumed = e.defaultPrevented;
      const event = {
        key: e.key,
        isTextInputFocused: isTextInputFocused(),
        timestamp: Date.now(),
      };
      const { action, nextState } = matchKey(DEFAULT_BINDINGS, matcherStateRef.current, event);
      matcherStateRef.current = nextState;
      if (action) {
        e.preventDefault();
        handleAction(action, consumed);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [isTextInputFocused, handleAction]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const event = { key: e.key, isTextInputFocused: isTextInputFocused(), timestamp: Date.now() };
      const { matched, nextState } = matchSequence(DEBUG_SEQUENCE, sequenceStateRef.current, event);
      sequenceStateRef.current = nextState;
      if (matched) useDebugStore.getState().toggle();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [isTextInputFocused]);

  useEffect(() => {
    // pointerdown, not click: a press held past the drag sensor's activation
    // delay makes dnd-kit swallow the click that follows it (see the note on
    // TaskItem's onPointerUp), which would otherwise make an outside click
    // silently fail to deselect too.
    const handler = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (target.closest('[data-task-id], [data-card-id], .detail-panel, [role="menu"], [role="dialog"]:not(.detail-panel)')) return;
      useTaskSelectionStore.getState().clearSelection();
      cancelPendingOpen();
      if (e.button === 0) closeTaskDetails({ restoreFocus: false });
    };
    document.addEventListener('pointerdown', handler);
    return () => document.removeEventListener('pointerdown', handler);
  }, []);

  const handleQuickAdd: QuickAddProps['onSubmit'] = (submission, type) => {
    const openCollectionId = /^\/collection\/([^/]+)$/.exec(location.pathname)?.[1];
    if (import.meta.env.DEV) console.log('Quick add:', { ...submission, type });
    return createTaskFromDraft(submission, { type, collectionId: openCollectionId })
      .then((created) => {
        if (created.collectionId) qc.invalidateQueries({ queryKey: ['collection', created.collectionId] });
        qc.invalidateQueries({ queryKey: ['today'] });
        qc.invalidateQueries({ queryKey: ['upcoming'] });
        qc.invalidateQueries({ queryKey: ['inbox'] });
        qc.invalidateQueries({ queryKey: ['tasks'] });
        window.dispatchEvent(new CustomEvent('task-created', { detail: created }));
      })
      .catch((err) => {
        console.error('Failed to quick add task:', err);
        throw err;
      });
  };

  return (
    <div
      className={`app-shell fixed inset-0 flex flex-col bg-(--planner-page-bg) overflow-hidden${preferences?.smallCaps ? ' small-caps' : ''}${preferences?.fullWidth ? ' full-width' : ''}${preferences?.alignTaskItemsRight ? ' align-task-items-right' : ''}`}
    >
      {preferencesLoading ? (
        <div className="flex-1 flex items-center justify-center text-ink-light">
          {t('common.loading')}
        </div>
      ) : (
        <PlannerDragProvider>
          <TopBar
            onOpenSearch={() => setSearchOpen(true)}
            onOpenShortcuts={() => setHelpOpen(true)}
            updateAvailable={updateAvailable}
          />

          <DateDisplayContext value={dateDisplayFormat}>
            <div className="app-shell-body">
              <main
                className="app-shell-main-content main-content min-h-0 min-w-0 flex-1 overflow-y-auto p-6"
                style={{
                  backgroundColor: 'var(--planner-page-bg)',
                  ...(preferences?.showDots === false ? { backgroundImage: 'none' } : {}),
                }}
              >
                <PullToRefresh />
                <div className="page-container mx-auto w-full max-w-page">
                  <Outlet />
                </div>
              </main>
              <TaskDetailHost />
            </div>
          </DateDisplayContext>

          <div id={MOBILE_TOOLBAR_SLOT_ID} className="page-toolbar-mobile-slot" />

        </PlannerDragProvider>
      )}

      {/* Overlays */}
      <DateDisplayContext value={dateDisplayFormat}>
        <QuickAdd isOpen={quickAddOpen} onClose={() => setQuickAddOpen(false)} onSubmit={handleQuickAdd} />
      </DateDisplayContext>

      <SearchOverlay
        isOpen={searchOpen}
        onClose={() => setSearchOpen(false)}
      />

      <AgentNotice message={agentNotice} onDone={clearAgentNotice} />

      {/* Help panel */}
      {helpOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t('shell.keyboardShortcuts')}
          onClick={() => setHelpOpen(false)}
          className="app-shell-help-dialog fixed inset-0 z-[100] bg-(--planner-backdrop) backdrop-blur-[2px] flex items-center justify-center"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="app-shell-help-dialog-content flex max-h-[calc(100dvh-48px)] flex-col border border-border-subtle rounded-md py-6 px-8 min-w-[320px] shadow-overlay"
            style={{ backgroundColor: 'var(--planner-overlay-bg)' }}
          >
            <h2 className="app-shell-help-title text-base font-semibold text-ink mb-4">
              {t('shell.keyboardShortcuts')}
            </h2>
            <div className="min-h-0 overflow-y-auto">
              <table className="app-shell-help-shortcuts w-full border-collapse text-[13px]">
                <tbody>
                  {[
                    ['q', t('shell.quickAddTask')],
                    ['/', t('common.search')],
                    ['?', t('shell.togglePanel')],
                    ['g i', t('shell.goInbox')],
                    ['g d', t('shell.goDaily')],
                    ['g h', t('shell.goHabits')],
                    ['g s', t('shell.goSettings')],
                    ['v l', t('shell.viewList')],
                    ['v k', t('shell.viewColumns')],
                    ['v s', t('shell.viewStyle')],
                    ['v 1-6', t('shell.viewDays')],
                    ['v w', t('shell.viewWeek')],
                    ['v m', t('shell.viewMonth')],
                    ['v f', t('view.fullWidth')],
                    ['t', t('page.today')],
                    ['[', t('view.previous')],
                    [']', t('view.next')],
                    ['Enter', t('shell.editSelected')],
                    ['o', t('detail.open')],
                    ['Delete', t('shell.deleteSelected')],
                    ['Esc', t('shell.closeDialog')],
                  ].map(([key, desc]) => (
                    <tr key={key}>
                      <td className="py-1 px-0 w-20">
                        {key.split(' ').map((k, i) => (
                          <span key={i}>
                            {i > 0 && <span className="mx-1 text-ink-light">{t('shell.then')}</span>}
                            <kbd>{k}</kbd>
                          </span>
                        ))}
                      </td>
                      <td className="py-1 pl-3 text-ink">{desc}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="app-shell-help-footer mt-4 text-right">
              <Button variant="primary" onClick={() => setHelpOpen(false)}>
                {t('common.close')}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
