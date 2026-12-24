import { useState, type RefObject } from 'react';
import type { TaskDetailTask } from '../../contracts/taskDetail';
import { useCustomFields } from '../../hooks/useCustomFields';
import { useI18n } from '../../i18n/I18nContext';
import { offeredFields, toFieldRef, type TaskFieldRef } from '../../utils/customFields';
import { customFieldIcon } from '../customFieldIcons';
import { DetailPopover } from './DetailPopover';
import { FieldValueForm } from './FieldValueForm';

export function AddField({ task, triggerRef }: { task: TaskDetailTask; triggerRef: RefObject<HTMLButtonElement | null> }) {
  const { t } = useI18n();
  return (
    <DetailPopover label={t('customFields.add')} triggerRef={triggerRef} triggerClassName="detail-text-button" trigger={t('customFields.add')}>
      {(close) => <AddFieldSteps task={task} onDone={close} />}
    </DetailPopover>
  );
}

function AddFieldSteps({ task, onDone }: { task: TaskDetailTask; onDone: () => void }) {
  const [chosen, setChosen] = useState<TaskFieldRef | null>(null);
  if (chosen) return <FieldValueForm taskId={task.id} field={chosen} onSaved={onDone} />;
  return <FieldPicker task={task} onChoose={setChosen} />;
}

function FieldPicker({ task, onChoose }: { task: TaskDetailTask; onChoose: (field: TaskFieldRef) => void }) {
  const { t } = useI18n();
  const query = useCustomFields(task.collectionId);
  if (query.isPending) return <p role="status" className="detail-field-message">{t('common.loading')}</p>;
  const offered = offeredFields(query.data ?? [], task.fields);
  return (
    <>
      {query.isError && <p role="alert" className="detail-field-message detail-error-text">{t('customFields.loadFailed')}</p>}
      {query.isSuccess && offered.length === 0 && <p className="detail-field-message">{t('customFields.noneToAdd')}</p>}
      {offered.length > 0 && (
        <ul className="detail-field-list" aria-label={t('customFields.title')}>
          {offered.map((field, index) => {
            const Icon = customFieldIcon(field.icon);
            return (
              <li key={field.id}>
                <button type="button" className="page-menu-item" autoFocus={index === 0} onClick={() => onChoose(toFieldRef(field))}>
                  <Icon size={14} aria-hidden="true" />
                  <span className="page-menu-item-label">{field.name}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
