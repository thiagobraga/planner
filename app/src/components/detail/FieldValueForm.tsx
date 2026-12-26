import { useState, type FormEvent, type ReactNode } from 'react';
import type { TaskDetailField } from '../../contracts/taskDetail';
import { useSaveFieldValue } from '../../hooks/useCustomFields';
import { useI18n } from '../../i18n/I18nContext';
import { formErrors } from '../../utils/customFields';
import type { TaskFieldRef } from '../../types/customField';
import { Button } from '../ui/Button';
import { LabeledInput } from './LabeledInput';

/** Changes the `saved` value of a field on a task, or without one adds a value. It stays open until the server answers, so an error shows next to what was typed. */
export function FieldValueForm({ taskId, field, saved, onSaved, children }: {
  taskId: string;
  field: TaskFieldRef;
  saved?: Pick<TaskDetailField, 'id' | 'value' | 'url'>;
  onSaved: () => void;
  /** Other actions on the value, shown beside Save. */
  children?: ReactNode;
}) {
  const { t } = useI18n();
  const [value, setValue] = useState(saved?.value ?? '');
  const [url, setUrl] = useState(saved?.url ?? '');
  const save = useSaveFieldValue(taskId);
  const errors = formErrors(save.error, ['value', 'url'], t('customFields.saveFailed'));
  const ready = value.trim() !== '';

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!ready || save.isPending) return;
    save.mutate({ field, valueId: saved?.id, value: value.trim(), url: url.trim() || null }, { onSuccess: onSaved });
  };

  return (
    <form className="detail-field-form" aria-label={field.name} onSubmit={submit}>
      <LabeledInput
        label={t('customFields.value')}
        value={value}
        maxLength={500}
        autoFocus
        error={errors.inputs.value}
        onChange={(event) => setValue(event.target.value)}
      />
      <LabeledInput
        label={t('customFields.link')}
        value={url}
        maxLength={2048}
        inputMode="url"
        placeholder="https://"
        help={t('customFields.linkHelp')}
        error={errors.inputs.url}
        onChange={(event) => setUrl(event.target.value)}
      />
      {errors.form && <p role="alert" className="detail-field-message detail-error-text">{errors.form}</p>}
      <div className="detail-field-actions">
        {children}
        <Button type="submit" variant="primary" size="md" disabled={!ready} aria-busy={save.isPending}>{t('common.save')}</Button>
      </div>
    </form>
  );
}
