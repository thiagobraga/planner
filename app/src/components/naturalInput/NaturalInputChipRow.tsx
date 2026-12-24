import { useContext } from 'react';
import { AlarmClock, Calendar, Clock, Flag, Folder, Hourglass, Plus, Repeat, Tag, X, type LucideIcon } from 'lucide-react';
import { DateDisplayContext } from '../../contexts/DateDisplayContext';
import { useI18n } from '../../i18n/I18nContext';
import type { DateDisplayFormat } from '../../types/api';
import type { Locale, TranslationKey } from '../../types/i18n';
import type { NaturalInputFields, NaturalInputKind, NaturalInputSpan, NewNames } from '../../types/naturalInput';
import type { NaturalInputChipRowProps } from '../../types/naturalInputField';
import { formatDueDate } from '../../utils/formatDueDate';
import { isSameLabel, toLabelName } from '../../utils/labelName';
import { recurrenceChipLabel, recurrenceSummary } from '../../utils/recurrenceSummary';
import { formatDuration } from '../../utils/taskTime';

interface Slot {
  kind: NaturalInputKind;
  Icon: LucideIcon;
  /** One pill per value. */
  values: (fields: NaturalInputFields, locale: Locale, dateFormat: DateDisplayFormat) => (string | undefined)[];
}

const SLOTS: Slot[] = [
  {
    kind: 'date',
    Icon: Calendar,
    values: ({ dueDate }, locale, dateFormat) => [dueDate && formatDueDate(dueDate, locale, dateFormat)],
  },
  { kind: 'time', Icon: Clock, values: ({ dueTime }) => [dueTime] },
  {
    kind: 'duration',
    Icon: Hourglass,
    values: ({ durationMinutes }) => [durationMinutes ? formatDuration(durationMinutes) : undefined],
  },
  {
    kind: 'deadline',
    Icon: AlarmClock,
    values: ({ deadlineDate, deadlineTime }, locale, dateFormat) => [
      deadlineDate && [formatDueDate(deadlineDate, locale, dateFormat), deadlineTime].filter(Boolean).join(' '),
    ],
  },
  { kind: 'collection', Icon: Folder, values: ({ collectionName }) => [collectionName] },
  { kind: 'tag', Icon: Tag, values: ({ tagNames }) => tagNames.map(toLabelName) },
  { kind: 'priority', Icon: Flag, values: ({ priority }) => [priority && `P${priority}`] },
  {
    kind: 'repeat',
    Icon: Repeat,
    values: ({ recurrenceRule }, locale) => [recurrenceRule && recurrenceChipLabel(recurrenceRule, locale)],
  },
];

function spansBehind(kind: NaturalInputKind, value: string, spans: NaturalInputSpan[]): NaturalInputSpan[] {
  const own = spans.filter((span) => span.kind === kind);
  if (kind === 'tag') return own.filter(({ text }) => isSameLabel(text.slice(1), value));
  // "every friday" sets the date of the first one too.
  if (kind === 'date' && own.length === 0) return spans.filter((span) => span.kind === 'repeat');
  return own;
}

/** The slot name for a value that saving creates; none for one that exists. */
function newValueKey(kind: NaturalInputKind, value: string, { newCollectionName, newTagNames }: NewNames): TranslationKey | undefined {
  if (kind === 'collection' && value === newCollectionName) return 'naturalInput.new.collection';
  if (kind === 'tag' && newTagNames.some((name) => isSameLabel(name, value))) return 'naturalInput.new.tag';
  return undefined;
}

/** What was recognised in the text of a `NaturalInputField`: eight slots, each lit once it has a value. */
export function NaturalInputChipRow({
  parse: { spans, fields },
  newNames,
  onRemove,
  className = '',
}: NaturalInputChipRowProps) {
  const { locale, t } = useI18n();
  const dateFormat = useContext(DateDisplayContext);

  const pillsOf = ({ kind, values }: Slot) =>
    values(fields, locale, dateFormat).flatMap((value) => {
      const behind = value ? spansBehind(kind, value, spans) : [];
      const newKey = value && newValueKey(kind, value, newNames);
      return value && behind.length > 0 ? [{ value, behind, newName: newKey && t(newKey) }] : [];
    });

  return (
    // Focus stays in the text field, because many fields submit on blur. A click must not reach
    // the page either: the lists answer one by focusing their own field.
    <div
      role="group"
      aria-label={t('naturalInput.recognized')}
      aria-live="polite"
      className={`flex min-h-5 flex-wrap items-center gap-x-1.5 gap-y-1 ${className}`}
      onMouseDown={(event) => event.preventDefault()}
      onClick={(event) => event.stopPropagation()}
    >
      {SLOTS.map((slot) => {
        const { kind, Icon } = slot;
        const name = t(`naturalInput.${kind}`);
        const icon = <Icon size={12} strokeWidth={1.8} aria-hidden="true" className="shrink-0" />;
        const pills = pillsOf(slot);

        if (pills.length === 0) {
          return (
            <span key={kind} title={name} aria-hidden="true" className="inline-flex h-5 w-5 items-center justify-center text-ink-light opacity-45">
              {icon}
            </span>
          );
        }
        return pills.map(({ value, behind, newName }) => (
          <span
            key={`${kind}:${value}`}
            title={kind === 'repeat' && fields.recurrenceRule ? recurrenceSummary(fields.recurrenceRule, locale) : newName ?? name}
            className="relative inline-flex h-5 max-w-full items-center gap-1.25 whitespace-nowrap rounded-md bg-border-subtle pl-1.5 pr-0.5 text-[11px] leading-5 text-ink"
          >
            {icon}
            <span className="sr-only">{newName ?? name}: </span>
            {newName && <Plus size={10} strokeWidth={1.8} aria-hidden="true" className="shrink-0" />}
            <span className="truncate">{value}</span>
            <button
              type="button"
              aria-label={t(`naturalInput.remove.${kind}`, { value })}
              onClick={() => onRemove(behind)}
              className="relative inline-flex h-4 w-4 shrink-0 cursor-pointer items-center justify-center rounded-md border-0 bg-transparent p-0 text-ink-light before:absolute before:-inset-1 before:content-[''] hover:text-ink"
            >
              <X size={10} strokeWidth={1.8} aria-hidden="true" />
            </button>
          </span>
        ));
      })}
    </div>
  );
}
