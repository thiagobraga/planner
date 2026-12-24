import { useRef, useState } from 'react';
import { useI18n } from '../i18n/I18nContext';
import type { NaturalInputSubmission } from '../types/naturalInput';
import type { NaturalInputFieldHandle } from '../types/naturalInputField';
import type { QuickAddProps, QuickAddType } from '../types/widgets';
import { NaturalInputField } from './naturalInput/NaturalInputField';

/** BuJo rapid-logging prefixes, mirroring TaskItem's inline conversion markers. */
const QUICK_ADD_PREFIXES: Record<string, QuickAddType> = {
  '-': 'note',
  '(': 'event',
};

/** Takes the prefix off the title; `text` is what was typed. */
function readPrefix(text: string, submission: NaturalInputSubmission): [NaturalInputSubmission, QuickAddType] {
  const prefixed = text.trim().match(/^([-*(])\s+(.+)/);
  if (!prefixed) return [submission, 'task'];
  const [, prefix, rest] = prefixed;
  // Nothing follows the prefix when every other word was recognised.
  const title = submission.title.slice(prefix.length).trim() || rest;
  return [{ ...submission, title }, QUICK_ADD_PREFIXES[prefix] ?? 'task'];
}

export function QuickAdd({ isOpen, ...props }: QuickAddProps) {
  return isOpen ? <QuickAddDialog {...props} /> : null;
}

function QuickAddDialog({ onClose, onSubmit }: Omit<QuickAddProps, 'isOpen'>) {
  const { t } = useI18n();
  const [text, setText] = useState('');
  const [hasFailed, setHasFailed] = useState(false);
  const textRef = useRef('');
  const fieldRef = useRef<NaturalInputFieldHandle>(null);
  const isEmpty = !text.trim();

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    }
  };

  const changeText = (next: string) => {
    textRef.current = next;
    setText(next);
  };

  const handleSubmit = async (submission: NaturalInputSubmission) => {
    setHasFailed(false);
    try {
      await onSubmit(...readPrefix(text, submission));
      // By now the next task may be half typed, or this dialog closed and another one open.
      if (fieldRef.current && !textRef.current) onClose();
    } catch (error) {
      setHasFailed(true);
      throw error;
    }
  };

  const handleOverlayClick = (e: React.MouseEvent) => {
    if (e.target === e.currentTarget) onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('shell.quickAddTask')}
      onClick={handleOverlayClick}
      className="fixed inset-0 z-[100] flex items-start justify-center pt-[120px]"
    >
      <div className="rounded-md border border-border-subtle w-[560px] max-w-[calc(100vw-48px)] shadow-overlay overflow-hidden" style={{ backgroundColor: 'var(--planner-overlay-bg)' }}>
        {/* Header */}
        <div className="px-5 pt-4 pb-2 border-b border-border-subtle flex items-center justify-between">
          <span className="text-xs tracking-[0.08em] uppercase text-ink-light font-medium">
            {t('quickAdd.title')}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('quickAdd.close')}
            className="bg-transparent border-0 text-ink-light cursor-pointer text-lg leading-none px-0.5"
          >
            ×
          </button>
        </div>

        {/* Input */}
        <div className="px-5 pt-3 pb-4">
          <NaturalInputField
            ref={fieldRef}
            autoFocus
            showChips="always"
            label={t('quickAdd.taskTitle')}
            placeholder={t('quickAdd.placeholder')}
            textClassName="text-[15px] leading-6 text-ink caret-ink"
            onTextChange={changeText}
            onKeyDown={handleKeyDown}
            onSubmit={handleSubmit}
          />

          {hasFailed && <p role="alert" className="m-0 mt-3 text-sm leading-6 text-danger-text">{t('board.addTaskFailed')}</p>}

          {/* Footer */}
          <div className="mt-3 flex justify-between items-center h-6">
            <span className="text-[11px] text-ink-light">
              <kbd>Esc</kbd>
              {' '}{t('quickAdd.toClose')}
            </span>
            <button
              type="button"
              onClick={() => fieldRef.current?.submit()}
              disabled={isEmpty}
              className={`py-1 px-4 border-0 rounded text-[13px] leading-6 transition-colors duration-[120ms] ${isEmpty ? 'bg-border-subtle text-ink-light cursor-default' : 'bg-ink text-cream cursor-pointer'}`}
            >
              {t('quickAdd.add')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
