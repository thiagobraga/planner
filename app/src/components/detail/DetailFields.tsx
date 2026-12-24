import { useRef } from 'react';
import { Pencil } from 'lucide-react';
import { getCurrentUserId } from '../../api/client';
import type { TaskDetailField, TaskDetailTask } from '../../contracts/taskDetail';
import { useClearTaskField } from '../../hooks/useCustomFields';
import { useI18n } from '../../i18n/I18nContext';
import { canChangeField, formErrors } from '../../utils/customFields';
import { FieldChip } from '../FieldChips';
import { Button } from '../ui/Button';
import { AddField } from './AddField';
import { DetailPopover } from './DetailPopover';
import { FieldValueForm } from './FieldValueForm';
import './detailFields.css';

/** The task's custom fields in the panel: the row's chips, an edit button on the ones the viewer may change, and Add field. */
export function DetailFields({ task }: { task: TaskDetailTask }) {
  const { t } = useI18n();
  const addRef = useRef<HTMLButtonElement>(null);
  const clear = useClearTaskField(task.id);
  const clearError = formErrors(clear.error, [], t('customFields.saveFailed')).form;
  const viewerId = getCurrentUserId();
  // The edit button goes away with its value, so focus moves to the control that stays.
  const clearValue = (fieldId: string) => {
    addRef.current?.focus();
    clear.mutate(fieldId);
  };

  return (
    <>
      {task.fields.map((field) => (
        <span key={field.fieldId} className="detail-field">
          <FieldChip field={field} />
          {canChangeField(field, viewerId) && (
            <FieldEditor taskId={task.id} field={field} onClear={() => clearValue(field.fieldId)} />
          )}
        </span>
      ))}
      <AddField task={task} triggerRef={addRef} />
      {clearError && <p role="alert" className="detail-field-message detail-error-text">{clearError}</p>}
    </>
  );
}

function FieldEditor({ taskId, field, onClear }: { taskId: string; field: TaskDetailField; onClear: () => void }) {
  const { t } = useI18n();
  const triggerRef = useRef<HTMLButtonElement>(null);
  return (
    <DetailPopover
      label={t('customFields.edit', { name: field.name })}
      triggerRef={triggerRef}
      triggerClassName="detail-field-edit"
      trigger={<Pencil size={12} aria-hidden="true" />}
    >
      {(close) => (
        <FieldValueForm taskId={taskId} field={field} value={field.value} url={field.url} onSaved={close}>
          <Button variant="secondary" size="md" onClick={onClear}>{t('customFields.clear')}</Button>
        </FieldValueForm>
      )}
    </DetailPopover>
  );
}
