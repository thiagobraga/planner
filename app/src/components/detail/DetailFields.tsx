import { useRef } from 'react';
import { getCurrentUserId } from '../../api/client';
import type { TaskDetailTask } from '../../contracts/taskDetail';
import { useClearTaskField, useUsableCustomFields } from '../../hooks/useCustomFields';
import { useI18n } from '../../i18n/I18nContext';
import { canChangeField, formErrors, isFromElsewhere } from '../../utils/customFields';
import { FieldChip } from '../FieldChips';
import { AddField } from './AddField';
import { FieldEditor } from './FieldEditor';
import './detailFields.css';

/** The task's custom fields in the panel: the row's chips, an edit button on the ones the viewer may change, and Add field. */
export function DetailFields({ task }: { task: TaskDetailTask }) {
  const { t } = useI18n();
  const addRef = useRef<HTMLButtonElement>(null);
  const clear = useClearTaskField(task.id);
  const clearError = formErrors(clear.error, [], t('customFields.saveFailed')).form;
  const usable = useUsableCustomFields(task.fields.some((field) => isFromElsewhere(field, task.collectionId)));
  const viewer = { id: getCurrentUserId(), taskCollectionId: task.collectionId, usableFields: usable.data ?? [] };
  // The edit button goes away with its value, so focus moves to the control that stays.
  const focusAdd = () => addRef.current?.focus();
  const clearValue = (fieldId: string) => {
    focusAdd();
    clear.mutate(fieldId);
  };

  return (
    <>
      {task.fields.map((field) => (
        <span key={field.fieldId} className="detail-field">
          <FieldChip field={field} />
          {canChangeField(field, viewer) && (
            <FieldEditor task={task} field={field} onClear={() => clearValue(field.fieldId)} onDeleted={focusAdd} />
          )}
        </span>
      ))}
      <AddField task={task} triggerRef={addRef} />
      {clearError && <p role="alert" className="detail-field-message detail-error-text">{clearError}</p>}
    </>
  );
}
