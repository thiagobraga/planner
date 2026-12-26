import { useId, useState, type FormEvent } from 'react';
import { ApiError } from '../../api/client';
import type { CustomField, CustomFieldIcon } from '../../contracts/customField';
import { useSaveCustomField } from '../../hooks/useCustomFields';
import { useI18n } from '../../i18n/I18nContext';
import type { TranslationKey } from '../../types/i18n';
import { formErrors, isFromElsewhere } from '../../utils/customFields';
import { CUSTOM_FIELD_ICON_NAMES, FieldIcon } from '../FieldIcon';
import { Button } from '../ui/Button';
import { ButtonGroup } from '../ui/ButtonGroup';
import { Select } from '../ui/Select';
import { FieldColorInput } from './FieldColorInput';
import { LabeledInput } from './LabeledInput';

type Scope = 'personal' | 'collection';

const SCOPE_LABEL: Record<Scope, TranslationKey> = {
  personal: 'customFields.scopePersonal',
  collection: 'customFields.scopeCollection',
};

/** The field itself: name, icon, color, link template and, only while creating it, its scope. */
export function FieldDefinitionForm({ collectionId, field, onSaved, onCancel }: {
  collectionId: string;
  /** The field to change; omitted to create one. */
  field?: CustomField;
  onSaved: (field: CustomField) => void;
  onCancel: () => void;
}) {
  const { t } = useI18n();
  const scopeId = useId();
  const [name, setName] = useState(field?.name ?? '');
  const [icon, setIcon] = useState<CustomFieldIcon>(field?.icon ?? 'link');
  const [color, setColor] = useState(field?.color ?? null);
  const [scope, setScope] = useState<Scope>(field?.collectionId ? 'collection' : 'personal');
  const [linkTemplate, setLinkTemplate] = useState(field?.linkTemplate ?? '');
  const save = useSaveCustomField(field);
  const nameTaken = save.error instanceof ApiError && save.error.status === 409;
  const errors = formErrors(nameTaken ? null : save.error, ['name', 'linkTemplate'], t('customFields.saveFailed'));
  const ready = name.trim() !== '';

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!ready || save.isPending) return;
    save.mutate(
      {
        name: name.trim(),
        icon,
        color,
        linkTemplate: linkTemplate.trim() || null,
        ...(scope === 'collection' ? { collectionId } : {}),
      },
      { onSuccess: onSaved },
    );
  };

  return (
    <form className="detail-field-form" aria-label={t(field ? 'customFields.editField' : 'customFields.create')} onSubmit={submit}>
      <LabeledInput
        label={t('customFields.name')}
        value={name}
        maxLength={60}
        autoFocus
        error={nameTaken ? t('customFields.nameTaken') : errors.inputs.name}
        onChange={(event) => setName(event.target.value)}
      />
      <div>
        <span className="detail-field-label" aria-hidden="true">{t('customFields.icon')}</span>
        <ButtonGroup
          mode="single"
          aria-label={t('customFields.icon')}
          className="detail-field-icons"
          value={icon}
          onChange={setIcon}
          items={CUSTOM_FIELD_ICON_NAMES.map((option) => ({
            value: option,
            label: t(`customFields.icon.${option}`),
            icon: <FieldIcon icon={option} size={14} />,
          }))}
        />
      </div>
      <FieldColorInput value={color} onChange={setColor} />
      {field ? !isFromElsewhere(field, collectionId) && (
        <div>
          <span className="detail-field-label">{t('customFields.scope')}</span>
          <p className="detail-field-message">{t(SCOPE_LABEL[scope])}</p>
        </div>
      ) : (
        <div>
          <label htmlFor={scopeId} className="detail-field-label">{t('customFields.scope')}</label>
          <Select id={scopeId} value={scope} onChange={(event) => setScope(event.target.value as Scope)}>
            <option value="personal">{t(SCOPE_LABEL.personal)}</option>
            <option value="collection">{t(SCOPE_LABEL.collection)}</option>
          </Select>
        </div>
      )}
      <LabeledInput
        label={t('customFields.template')}
        value={linkTemplate}
        maxLength={2048}
        inputMode="url"
        placeholder="https://github.com/org/repo/pull/{value}"
        help={t('customFields.templateHelp')}
        error={errors.inputs.linkTemplate}
        onChange={(event) => setLinkTemplate(event.target.value)}
      />
      {errors.form && <p role="alert" className="detail-field-message detail-error-text">{errors.form}</p>}
      <div className="detail-field-actions">
        <Button variant="secondary" size="md" onClick={onCancel}>{t('common.cancel')}</Button>
        <Button type="submit" variant="primary" size="md" disabled={!ready} aria-busy={save.isPending}>{t('common.save')}</Button>
      </div>
    </form>
  );
}
