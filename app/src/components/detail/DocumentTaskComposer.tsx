import { useRef, useState } from 'react';
import { useI18n } from '../../i18n/I18nContext';
import type { CreateSubtask } from '../../types/detail';
import type { NaturalInputSubmission } from '../../types/naturalInput';
import { NaturalInputField } from '../naturalInput/NaturalInputField';

interface DocumentTaskComposerProps {
  onCreate: CreateSubtask;
  onInserted: (taskId: string) => void;
  /** Closes the composer without a block. */
  onCancel: () => void;
}

/** One line for a new subtask; Enter creates the real child and drops its block at the caret. */
export function DocumentTaskComposer({ onCreate, onInserted, onCancel }: DocumentTaskComposerProps) {
  const { t } = useI18n();
  const isSavingRef = useRef(false);
  const [failed, setFailed] = useState(false);

  const create = async (submission: NaturalInputSubmission) => {
    if (!submission.title || isSavingRef.current) return;
    isSavingRef.current = true;
    setFailed(false);
    try {
      const subtaskId = await onCreate(submission);
      if (subtaskId) onInserted(subtaskId);
      else onCancel();
    } catch (error) {
      setFailed(true);
      throw error;
    } finally {
      isSavingRef.current = false;
    }
  };

  return (
    <div className="detail-task-composer">
      <div className="detail-task-composer-field">
        <NaturalInputField
          autoFocus
          // The text stays until the task is saved, since the field closes right after.
          initialText=""
          label={t('detail.newTaskTitle')}
          placeholder={t('detail.newTaskTitle')}
          textClassName="text-[14px] leading-6 text-ink"
          showChips="focused"
          onKeyDown={(event) => {
            if (event.key !== 'Escape') return;
            event.preventDefault();
            onCancel();
          }}
          onSubmit={create}
        />
      </div>
      {failed && <span role="alert" className="detail-error-text">{t('detail.taskCreateFailed')}</span>}
    </div>
  );
}
