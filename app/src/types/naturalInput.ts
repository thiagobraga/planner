import type { Locale } from './i18n';
import type { CreateTaskInput, RecurrenceRule } from './task';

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
  recurrenceRule?: RecurrenceRule;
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

export interface NaturalInputSubmission
  extends Pick<
    CreateTaskInput,
    | 'title'
    | 'priority'
    | 'collectionId'
    | 'dueDate'
    | 'dueTime'
    | 'durationMinutes'
    | 'deadlineDate'
    | 'deadlineTime'
  > {
  recurrenceRule?: RecurrenceRule;
  /** Today, set instead of `dueDate` when only a time was typed: the place's own date comes first. */
  impliedDueDate?: string;
  labelIds: string[];
  newTagNames: string[];
}

export interface NaturalInputDraftOptions {
  /** The title of the task being edited. Only what is typed after it is recognised. */
  initialText?: string;
  /** Loads the names that can be recognised. False for a title nobody is editing yet. */
  isActive?: boolean;
}

export interface NaturalInputDraft {
  text: string;
  setText: (text: string) => void;
  parse: NaturalInputParse;
  dismiss: (span: NaturalInputDismissal) => void;
  /** Back to `initialText`, or to an empty text without one. */
  reset: () => void;
  submission: () => NaturalInputSubmission;
}
