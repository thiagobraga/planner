import { Button } from './ui/Button';
import { useI18n } from '../i18n/I18nContext';

export function ShortcutsDialog({ onClose }: { onClose: () => void }) {
  const { t } = useI18n();
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('shell.keyboardShortcuts')}
      onClick={onClose}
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
                ['g c', t('collections.toggleShortcut')],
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
          <Button variant="primary" onClick={onClose}>
            {t('common.close')}
          </Button>
        </div>
      </div>
    </div>
  );
}
