import type { TaskDetailField } from '../contracts/taskDetail';
import { httpHref } from '../utils/customFields';
import { NO_DRAG_ATTR } from './dnd/sensors';
import { CUSTOM_FIELD_ICONS, isCustomFieldIcon } from './customFieldIcons';
import { TaskMetaChip } from './ui/Chip';
import './FieldChips.css';

export type FieldChipValue = Pick<TaskDetailField, 'fieldId' | 'name' | 'icon' | 'value' | 'href' | 'display'>;

/** A custom field as name | value. With a link the whole chip opens it in a new tab and never acts on the task. */
export function FieldChip({ field }: { field: FieldChipValue }) {
  const Icon = CUSTOM_FIELD_ICONS[isCustomFieldIcon(field.icon) ? field.icon : 'link'];
  const href = httpHref(field.href);
  const title = `${field.name}: ${field.value}`;
  const chip = (
    <TaskMetaChip
      className="min-w-0 max-w-full"
      textClassName="text-ink"
      primaryClassName="min-w-0"
      secondaryClassName="min-w-0"
      secondary={<span className="field-chip-value">{field.display}</span>}
    >
      <Icon className="w-3 h-3 shrink-0" aria-hidden="true" />
      <span className="field-chip-name">{field.name}</span>
    </TaskMetaChip>
  );
  if (!href) return <span className="field-chip" title={title}>{chip}</span>;
  return (
    <a
      className="field-chip field-chip--link"
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      title={title}
      draggable={false}
      {...{ [NO_DRAG_ATTR]: '' }}
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        if (event.key === 'Enter') event.stopPropagation();
      }}
    >
      {chip}
    </a>
  );
}

export function FieldChips({ fields }: { fields: FieldChipValue[] }) {
  return (
    <span className="task-item-fields inline-flex flex-wrap items-center gap-x-1.5 min-w-0 max-w-full">
      {fields.map((field) => <FieldChip key={field.fieldId} field={field} />)}
    </span>
  );
}
