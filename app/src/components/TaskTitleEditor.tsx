import { useEffect, useRef } from 'react';
import type { FocusEvent, KeyboardEvent } from 'react';
import { useI18n } from '../i18n/I18nContext';
import type { NaturalInputSubmission } from '../types/naturalInput';
import type { NaturalInputFieldHandle, NaturalInputSubmitTrigger } from '../types/naturalInputField';
import type { TaskTitleEditorProps } from '../types/task';
import { focusAtEnd, getCaret, getText, setCaret } from '../utils/editableText';
import { isTempId } from '../utils/taskRows';
import { NO_DRAG_ATTR } from './dnd/sensors';
import { NaturalInputField } from './naturalInput/NaturalInputField';
import { EditableText } from './ui/EditableText';

/**
 * Markdown-style prefixes that switch a row's type when typed at the start of
 * the line, mirroring how the same characters read in the journal itself.
 */
const CONVERSION_MARKERS: Record<string, 'task' | 'note' | 'event'> = {
  '-': 'note',
  '[': 'task',
  ']': 'task',
  '*': 'task',
  '(': 'event',
};

/** The text of a row while it is typed: a new task, or the title of an existing one. */
export function TaskTitleEditor({
  task, onCreateRow, onEditCommit, onEditCancel, onDelete, onAddBelow, onIndent, onConvertType,
}: TaskTitleEditorProps) {
  const { t } = useI18n();
  const isNew = isTempId(task.id);
  const elRef = useRef<HTMLDivElement>(null);
  const newTaskRef = useRef<NaturalInputFieldHandle>(null);
  // Closing the editor blurs it, and a blur saves.
  const isClosedRef = useRef(false);

  useEffect(() => {
    if (elRef.current) focusAtEnd(elRef.current);
  }, []);

  const convertTo = (type: 'task' | 'note' | 'event', el: HTMLDivElement, title: string) => {
    el.textContent = title;
    setCaret(el, 0);
    newTaskRef.current?.setText(title);
    onConvertType?.(task.id, type);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const value = getText(e.currentTarget);
    if (e.key === 'Escape') {
      e.preventDefault();
      isClosedRef.current = true;
      onEditCancel?.(task.id);
    } else if (e.key === 'Backspace' && value === '') {
      e.preventDefault();
      isClosedRef.current = true;
      onDelete?.(task.id);
    } else if (value === '' && CONVERSION_MARKERS[e.key] && CONVERSION_MARKERS[e.key] !== task.type) {
      e.preventDefault();
      onConvertType?.(task.id, CONVERSION_MARKERS[e.key]);
    } else if (e.key === ' ') {
      // Same conversion, but on a row that already has text: the marker only
      // counts as a prefix when it is the whole of what precedes the caret.
      const target = CONVERSION_MARKERS[value[0]];
      const caret = getCaret(e.currentTarget);
      if (caret.start === 1 && caret.end === 1 && target && task.type !== target) {
        e.preventDefault();
        convertTo(target, e.currentTarget, value.slice(1));
      }
    } else if (e.key === 'Tab') {
      e.preventDefault();
      const caret = getCaret(e.currentTarget);
      onIndent?.(task.id, e.shiftKey ? -1 : 1);
      requestAnimationFrame(() => {
        const el = elRef.current;
        if (!el) return;
        el.focus();
        setCaret(el, caret.start, caret.end);
      });
    }
  };

  // Mobile virtual keyboards often send keydown as key: 'Unidentified' (or skip
  // it) for '-', '*', '(', so the char lands in the input untouched; this
  // catches it after the fact and applies the same marker conversion.
  const handleTextChange = (value: string) => {
    const match = value.match(/^([-*(]|\[|\])(\s|$)/);
    const target = match ? CONVERSION_MARKERS[match[1]] : undefined;
    if (match && target && task.type !== target && elRef.current) {
      convertTo(target, elRef.current, value.slice(match[0].length));
    }
  };

  if (isNew) {
    const save = (submission: NaturalInputSubmission, trigger: NaturalInputSubmitTrigger) => {
      if (isClosedRef.current) return;
      if (!submission.title) {
        onEditCancel?.(task.id);
        return;
      }
      const saved = onCreateRow?.(task.id, submission);
      if (trigger === 'enter') onAddBelow?.(task.id);
      return saved;
    };

    return (
      <NaturalInputField
        ref={newTaskRef}
        fieldRef={elRef}
        initialText=""
        label={t('quickAdd.taskTitle')}
        textClassName="text-sm leading-6 text-ink"
        fieldClassName="task-item-title-input task-input"
        showChips="focused"
        submitOnBlur
        onKeyDown={handleKeyDown}
        onTextChange={handleTextChange}
        onSubmit={save}
      />
    );
  }

  return (
    <EditableText
      ref={elRef}
      {...{ [NO_DRAG_ATTR]: '' }}
      defaultValue={task.title}
      aria-label={t('quickAdd.taskTitle')}
      className="task-item-title-input task-input flex-1 w-full min-h-6 leading-6 text-sm text-ink bg-transparent border-0 outline-none p-0"
      spellCheck={false}
      onKeyDown={handleKeyDown}
      onValueChange={handleTextChange}
      onEnter={(title) => {
        isClosedRef.current = true;
        onEditCommit?.(task.id, title);
        onAddBelow?.(task.id);
      }}
      onBlur={(e: FocusEvent<HTMLDivElement>) => {
        if (!isClosedRef.current) onEditCommit?.(task.id, getText(e.currentTarget));
        isClosedRef.current = false;
      }}
    />
  );
}
