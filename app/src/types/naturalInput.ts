import type { Locale } from './i18n';

export type NaturalInputKind = 'date' | 'time' | 'duration' | 'deadline' | 'collection' | 'tag' | 'priority' | 'repeat';

export interface NaturalInputSpan {
  kind: NaturalInputKind;
  /** Index into the raw input. */
  start: number;
  /** Exclusive. */
  end: number;
  text: string;
}

export interface NaturalInputFields {
  dueDate?: string;
  /** HH:MM, 24h. */
  dueTime?: string;
  durationMinutes?: number;
  deadlineDate?: string;
  /** HH:MM, 24h. */
  deadlineTime?: string;
  /** The known collection name that matched, as given in the context. */
  collectionName?: string;
  /** Typed names without '@', in typed order, no duplicates. */
  tagNames: string[];
  priority?: 1 | 2 | 3;
  recurrenceRule?: object;
}

export interface NaturalInputParse {
  /** Sorted by start, never overlapping. */
  spans: NaturalInputSpan[];
  title: string;
  fields: NaturalInputFields;
}

/** A recognition the user undid; `text` is compared without case. */
export type NaturalInputDismissal = Pick<NaturalInputSpan, 'kind' | 'text'>;

export interface NaturalInputContext {
  locale: Locale;
  today: Date;
  collectionNames: string[];
  dismissed: NaturalInputDismissal[];
}
