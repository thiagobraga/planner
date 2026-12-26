import type { CSSProperties } from 'react';
import type { TaskDetailField } from '../contracts/taskDetail';
import { httpHref } from '../utils/customFields';
import { NO_DRAG_ATTR } from './dnd/sensors';
import { FieldIcon } from './FieldIcon';
import { TaskMetaChip } from './ui/Chip';
import './FieldChips.css';

export type FieldChipValue = Pick<TaskDetailField, 'fieldId' | 'name' | 'icon' | 'color' | 'value' | 'href' | 'display'>;

/** A custom field as name | value. With a link the whole chip opens it in a new tab and never acts on the task. */
export function FieldChip({ field }: { field: FieldChipValue }) {
  const href = httpHref(field.href);
  const className = `field-chip ${field.color ? 'field-chip--tinted' : ''} ${href ? 'field-chip--link' : ''}`;
  const style = field.color ? { '--field-color': field.color } as CSSProperties : undefined;
  const title = `${field.name}: ${field.value}`;
  const chip = (
    <TaskMetaChip
      className="min-w-0 max-w-full"
      textClassName="text-ink"
      primaryClassName="min-w-0"
      secondaryClassName="min-w-0"
      secondary={<span className="field-chip-value">{field.display}</span>}
    >
      <FieldIcon icon={field.icon} size={12} />
      <span className="field-chip-name">{field.name}</span>
    </TaskMetaChip>
  );
  if (!href) return <span className={className} style={style} title={title}>{chip}</span>;
  return (
    <a
      className={className}
      style={style}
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
