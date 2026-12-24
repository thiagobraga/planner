import { useRef, useState } from 'react';
import { useI18n } from '../../i18n/I18nContext';
import type { NaturalInputSubmission } from '../../types/naturalInput';
import type { NaturalInputFieldHandle } from '../../types/naturalInputField';
import type { TaskAddInputProps } from '../../types/taskAddInput';
import { NaturalInputField } from '../naturalInput/NaturalInputField';

/** The "New task" button at the end of a column of cards, and the card it opens to type one. */
export function BoardCardComposer({ onCreate }: Pick<TaskAddInputProps, 'onCreate'>) {
  const { t } = useI18n();
  const [isOpen, setIsOpen] = useState(false);
  const [text, setText] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);
  const textRef = useRef('');
  const fieldRef = useRef<NaturalInputFieldHandle>(null);
  const addButtonRef = useRef<HTMLButtonElement>(null);

  const changeText = (next: string) => {
    textRef.current = next;
    setText(next);
  };

  const close = () => {
    setIsOpen(false);
    changeText('');
    setHasFailed(false);
    requestAnimationFrame(() => addButtonRef.current?.focus());
  };

  const save = async (submission: NaturalInputSubmission) => {
    setIsSaving(true);
    setHasFailed(false);
    try {
      await onCreate(submission);
      // The next task may be half typed by now.
      if (!textRef.current) close();
    } catch (error) {
      setHasFailed(true);
      throw error;
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <>
      {isOpen && (
        <form
          className="board-card daily-board-editor"
          onSubmit={(event) => {
            event.preventDefault();
            fieldRef.current?.submit();
          }}
        >
          <div className="daily-board-field">
            <NaturalInputField
              ref={fieldRef}
              autoFocus
              showChips="focused"
              label={t('quickAdd.taskTitle')}
              placeholder={t('common.addTask')}
              textClassName="text-[13px] leading-6 text-ink"
              onTextChange={changeText}
              onKeyDown={(event) => {
                if (event.key !== 'Escape' || isSaving) return;
                event.preventDefault();
                close();
              }}
              onSubmit={save}
            />
          </div>
          {hasFailed && <p role="alert">{t('board.addTaskFailed')}</p>}
          {/* Taking focus from the field would close its icon row and move these buttons from under the pointer. */}
          <div className="daily-board-editor-actions" onMouseDown={(event) => event.preventDefault()}>
            <button className="daily-board-editor-save" type="submit" disabled={isSaving || !text.trim()}>{t('common.save')}</button>
            <button className="daily-board-editor-cancel" type="button" disabled={isSaving} onClick={close}>{t('common.cancel')}</button>
          </div>
        </form>
      )}
      <button ref={addButtonRef} type="button" className="daily-board-add-task" hidden={isOpen} onClick={() => setIsOpen(true)}>
        <span aria-hidden="true" className="daily-board-add-icon">+</span>
        <span>{t('common.addTask')}</span>
      </button>
    </>
  );
}
