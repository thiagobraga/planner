import { useRef, useState } from 'react';
import { PlaceholderBullet } from './ui/PlaceholderBullet';
import { NaturalInputField } from './naturalInput/NaturalInputField';
import { useI18n } from '../i18n/I18nContext';
import { blurOnEscape } from '../utils/editableText';
import type { NaturalInputSubmission } from '../types/naturalInput';
import type { TaskAddInputProps } from '../types/taskAddInput';

/** The "New task" line at the end of a list or column. */
export function TaskAddInput({ onCreate, inputRef, onKeyDown = blurOnEscape }: TaskAddInputProps) {
  const { t } = useI18n();
  // The field is already empty when it submits, and the error line repeats the whole text.
  const typedTextRef = useRef('');
  const [failedText, setFailedText] = useState('');

  const create = async (submission: NaturalInputSubmission) => {
    const typedText = typedTextRef.current;
    setFailedText('');
    try {
      await onCreate(submission);
    } catch (error) {
      setFailedText(typedText);
      throw error;
    }
  };

  return (
    <div>
      <div className="flex items-start min-h-6">
        <PlaceholderBullet />
        <NaturalInputField
          fieldRef={inputRef}
          label={t('common.addTask')}
          placeholder={t('common.addTask')}
          textClassName="text-[14px] leading-6 text-ink"
          fieldClassName="task-input task-add-input"
          showChips="focused"
          submitOnBlur
          onTextChange={(text) => {
            if (text) typedTextRef.current = text;
          }}
          onKeyDown={onKeyDown}
          onSubmit={create}
        />
      </div>
      {failedText && <p role="alert" className="m-0 ml-6 text-sm leading-6 text-danger-text">{t('board.addTaskFailed')}: {failedText}</p>}
    </div>
  );
}
