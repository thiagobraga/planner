import { useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { hasTypedFields } from '../../api/naturalInputUpdate';
import type { TaskDetailItem } from '../../contracts/taskDetail';
import { useI18n } from '../../i18n/I18nContext';
import type { NaturalInputSubmission } from '../../types/naturalInput';
import { NaturalInputField } from '../naturalInput/NaturalInputField';

interface DetailTitleProps {
  task: TaskDetailItem;
  /** Resolves once `task` is the saved one. */
  onSave: (submission: NaturalInputSubmission) => Promise<unknown>;
}

export function DetailTitle({ task, onSave }: DetailTitleProps) {
  const { t } = useI18n();
  const [savingTitle, setSavingTitle] = useState<string>();
  // Set while the field has focus, so a rename from elsewhere does not replace the text being typed.
  const [titleAtFocus, setTitleAtFocus] = useState<string>();
  const [editCount, setEditCount] = useState(0);
  const [failedText, setFailedText] = useState('');
  const title = titleAtFocus ?? savingTitle ?? task.title;
  const textRef = useRef<string>(undefined);

  const endEdit = async (submission: NaturalInputSubmission) => {
    const typedText = textRef.current;
    textRef.current = undefined;
    setTitleAtFocus(undefined);
    setEditCount((count) => count + 1);
    if (typedText === undefined || !submission.title || (submission.title === title && !hasTypedFields(submission))) return;

    setFailedText('');
    setSavingTitle(submission.title);
    try {
      await onSave(submission);
    } catch {
      setFailedText(typedText);
    } finally {
      setSavingTitle((current) => (current === submission.title ? undefined : current));
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      event.currentTarget.blur();
    } else if (event.key === 'Escape' && textRef.current !== undefined) {
      event.preventDefault();
      event.stopPropagation();
      textRef.current = undefined;
      event.currentTarget.blur();
    }
  };

  return (
    <div className="min-w-0 flex-1" onFocus={() => setTitleAtFocus(title)}>
      <NaturalInputField
        key={`${editCount}:${title}`}
        initialText={title}
        label={t('detail.titleLabel')}
        textClassName={`detail-title ${task.isCompleted ? 'is-complete' : ''}`}
        showChips="focused"
        submitOnBlur
        onTextChange={(text) => { textRef.current = text; }}
        onKeyDown={handleKeyDown}
        onSubmit={endEdit}
      />
      {failedText && (
        <p role="alert" className="m-0 text-sm leading-6 text-danger-text">
          {t('task.saveFailed', { text: failedText })}
        </p>
      )}
    </div>
  );
}
