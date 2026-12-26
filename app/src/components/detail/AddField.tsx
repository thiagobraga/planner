import { useState, type RefObject } from 'react';
import { Plus } from 'lucide-react';
import type { CustomField } from '../../contracts/customField';
import type { TaskDetailTask } from '../../contracts/taskDetail';
import { useCustomFields } from '../../hooks/useCustomFields';
import { useI18n } from '../../i18n/I18nContext';
import { offeredFields, toFieldRef } from '../../utils/customFields';
import type { TaskFieldRef } from '../../types/customField';
import { FieldIcon } from '../FieldIcon';
import { DetailPopover } from './DetailPopover';
import { FieldDefinitionForm } from './FieldDefinitionForm';
import { FieldValueForm } from './FieldValueForm';

export function AddField({ task, triggerRef }: { task: TaskDetailTask; triggerRef: RefObject<HTMLButtonElement | null> }) {
  const { t } = useI18n();
  return (
    <DetailPopover label={t('customFields.add')} triggerRef={triggerRef} triggerClassName="detail-text-button detail-field-add" trigger={t('customFields.add')}>
      {(close) => <AddFieldSteps task={task} onDone={close} />}
    </DetailPopover>
  );
}

type AddStep = { kind: 'pick' } | { kind: 'create' } | { kind: 'value'; field: TaskFieldRef };

export function AddFieldSteps({ task, onDone }: { task: TaskDetailTask; onDone: () => void }) {
  const [step, setStep] = useState<AddStep>({ kind: 'pick' });
  const setValueOf = (field: CustomField) => setStep({ kind: 'value', field: toFieldRef(field) });
  switch (step.kind) {
    case 'value':
      return <FieldValueForm taskId={task.id} field={step.field} onSaved={onDone} />;
    case 'create':
      return <FieldDefinitionForm collectionId={task.collectionId} onSaved={setValueOf} onCancel={() => setStep({ kind: 'pick' })} />;
    case 'pick':
      return <FieldPicker collectionId={task.collectionId} onChoose={setValueOf} onCreate={() => setStep({ kind: 'create' })} />;
  }
}

function FieldPicker({ collectionId, onChoose, onCreate }: { collectionId: string; onChoose: (field: CustomField) => void; onCreate: () => void }) {
  const { t } = useI18n();
  const query = useCustomFields(collectionId);
  if (query.isPending) return <p role="status" className="detail-field-message">{t('common.loading')}</p>;
  const offered = offeredFields(query.data ?? []);
  return (
    <>
      {query.isError && <p role="alert" className="detail-field-message detail-error-text">{t('customFields.loadFailed')}</p>}
      {offered.length > 0 && (
        <ul className="detail-field-list" aria-label={t('customFields.title')}>
          {offered.map((field, index) => (
            <li key={field.id}>
              <button type="button" className="page-menu-item" autoFocus={index === 0} onClick={() => onChoose(field)}>
                <FieldIcon icon={field.icon} size={14} />
                <span className="page-menu-item-label">{field.name}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <button type="button" className="page-menu-item" autoFocus={offered.length === 0} onClick={onCreate}>
        <Plus size={14} aria-hidden="true" />
        <span className="page-menu-item-label">{t('customFields.create')}</span>
      </button>
    </>
  );
}
