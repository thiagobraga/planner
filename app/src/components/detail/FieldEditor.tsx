import { useRef, useState } from 'react';
import { Pencil } from 'lucide-react';
import type { TaskDetailField, TaskDetailTask } from '../../contracts/taskDetail';
import { useDeleteCustomField, useUsableCustomFields } from '../../hooks/useCustomFields';
import { useDialogKeys } from '../../hooks/useDialogKeys';
import { useI18n } from '../../i18n/I18nContext';
import { formErrors } from '../../utils/customFields';
import { ConfirmModal } from '../ConfirmModal';
import { Button } from '../ui/Button';
import { DetailPopover } from './DetailPopover';
import { FieldDefinitionForm } from './FieldDefinitionForm';
import { FieldValueForm } from './FieldValueForm';

interface FieldEditorProps {
  task: TaskDetailTask;
  field: TaskDetailField;
  onClear: () => void;
  onDeleted: () => void;
}

/** The pencil beside a chip: change or clear the value, or change or delete the field itself. */
export function FieldEditor(props: FieldEditorProps) {
  const { t } = useI18n();
  const triggerRef = useRef<HTMLButtonElement>(null);
  return (
    <DetailPopover
      label={t('customFields.edit', { name: `${props.field.name} ${props.field.value}` })}
      triggerRef={triggerRef}
      triggerClassName="detail-field-edit"
      trigger={<Pencil size={12} aria-hidden="true" />}
    >
      {(close) => <FieldEditorSteps {...props} onDone={close} />}
    </DetailPopover>
  );
}

export function FieldEditorSteps({ task, field, onClear, onDeleted, onDone }: FieldEditorProps & { onDone: () => void }) {
  const { t } = useI18n();
  const [step, setStep] = useState<'value' | 'field' | 'delete'>('value');
  const deleteRef = useRef<HTMLButtonElement>(null);
  const fields = useUsableCustomFields();
  const remove = useDeleteCustomField(task.id);
  const removeError = formErrors(remove.error, [], t('customFields.saveFailed')).form;

  const leaveConfirmation = () => {
    setStep('value');
    deleteRef.current?.focus();
  };

  if (step === 'field') {
    const definition = fields.data?.find((entry) => entry.id === field.fieldId);
    if (definition) {
      return <FieldDefinitionForm collectionId={task.collectionId} field={definition} onSaved={onDone} onCancel={() => setStep('value')} />;
    }
    return fields.isPending
      ? <p role="status" className="detail-field-message">{t('common.loading')}</p>
      : <p role="alert" className="detail-field-message detail-error-text">{t('customFields.loadFailed')}</p>;
  }

  return (
    <>
      <FieldValueForm taskId={task.id} field={field} saved={field} onSaved={onDone}>
        <Button variant="secondary" size="md" onClick={onClear}>{t('customFields.clear')}</Button>
      </FieldValueForm>
      <div className="detail-field-manage">
        <button type="button" className="detail-text-button" onClick={() => setStep('field')}>{t('customFields.editField')}</button>
        <button ref={deleteRef} type="button" className="detail-text-button detail-error-text" onClick={() => setStep('delete')}>{t('customFields.deleteField')}</button>
      </div>
      {removeError && <p role="alert" className="detail-field-message detail-error-text">{removeError}</p>}
      {step === 'delete' && (
        <ConfirmDelete
          name={field.name}
          onCancel={leaveConfirmation}
          onConfirm={() => {
            leaveConfirmation();
            // The popover goes away with the field, so what follows cannot hang on it; a failure stays in `remove.error`.
            remove.mutateAsync(field.fieldId).then(onDeleted, () => {});
          }}
        />
      )}
    </>
  );
}

function ConfirmDelete({ name, onConfirm, onCancel }: { name: string; onConfirm: () => void; onCancel: () => void }) {
  const { t } = useI18n();
  const ref = useRef<HTMLDivElement>(null);
  const onKeyDown = useDialogKeys(ref, onCancel);
  return (
    <div ref={ref} onKeyDown={onKeyDown}>
      <ConfirmModal
        isOpen
        title={t('customFields.deleteTitle', { name })}
        message={t('customFields.deleteMessage')}
        confirmLabel={t('customFields.deleteField')}
        onConfirm={onConfirm}
        onCancel={onCancel}
      />
    </div>
  );
}
