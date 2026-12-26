import { useState, type KeyboardEvent } from 'react';
import { Pencil, Plus } from 'lucide-react';
import type { TaskDetailTask } from '../../contracts/taskDetail';
import { useChangeableFields, useClearFieldValue } from '../../hooks/useCustomFields';
import { useI18n } from '../../i18n/I18nContext';
import { formErrors } from '../../utils/customFields';
import { moveFocusByArrow } from '../../utils/focusTrap';
import { AddFieldSteps } from './AddField';
import { FieldEditorSteps } from './FieldEditor';
import './detailFields.css';

type Step = { kind: 'list' } | { kind: 'add' } | { kind: 'edit'; valueId: string };

/** The task's custom fields in its context menu: the values the viewer may change, and Add field, each with the form the details use. */
export function TaskFieldsMenu({ task }: { task: TaskDetailTask }) {
  const { t } = useI18n();
  const [step, setStep] = useState<Step>({ kind: 'list' });
  const clear = useClearFieldValue(task.id);
  const clearError = formErrors(clear.error, [], t('customFields.saveFailed')).form;
  const fields = useChangeableFields(task);
  const toList = () => setStep({ kind: 'list' });
  // The value can be deleted elsewhere while its form is open.
  const edited = step.kind === 'edit' ? fields.find(({ id }) => id === step.valueId) : undefined;

  if (step.kind === 'add' || edited) {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      toList();
    };
    return (
      <div className="detail-field-popover" role="group" aria-label={t('taskEdit.customFields')} onKeyDown={onKeyDown}>
        {edited ? (
          <FieldEditorSteps
            task={task}
            field={edited}
            onClear={() => {
              clear.mutate(edited.id);
              toList();
            }}
            onDeleted={toList}
            onDone={toList}
          />
        ) : <AddFieldSteps task={task} onDone={toList} />}
      </div>
    );
  }

  return (
    <div className="detail-field-popover" role="group" aria-label={t('taskEdit.customFields')} onKeyDown={moveFocusByArrow}>
      {fields.map((field, index) => (
        <button key={field.id} type="button" className="page-menu-item" autoFocus={index === 0} onClick={() => setStep({ kind: 'edit', valueId: field.id })}>
          <Pencil size={14} aria-hidden="true" />
          <span className="page-menu-item-label">{field.name} {field.display}</span>
        </button>
      ))}
      <button type="button" className="page-menu-item" autoFocus={fields.length === 0} onClick={() => setStep({ kind: 'add' })}>
        <Plus size={14} aria-hidden="true" />
        <span className="page-menu-item-label">{t('customFields.add')}</span>
      </button>
      {clearError && <p role="alert" className="detail-field-message detail-error-text">{clearError}</p>}
    </div>
  );
}
