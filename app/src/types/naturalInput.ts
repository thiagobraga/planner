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
  /** The name that matched, as given in the context, or as typed after '@' when none did. */
  collectionName?: string;
  /** Typed names without '#', in typed order, no duplicates. */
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
  archivedCollectionNames: string[];
  dismissed: NaturalInputDismissal[];
}

/** A collection that exists, or the name of one to create, never both. */
type TypedCollection =
  | { collectionId?: string; newCollectionName?: never }
  | { collectionId?: never; newCollectionName?: string };

interface TypedFields
  extends Pick<
    CreateTaskInput,
    | 'title'
    | 'priority'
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

export type NaturalInputSubmission = TypedFields & TypedCollection;

/** Typed names that saving would create. */
export type NewNames = Pick<NaturalInputSubmission, 'newCollectionName' | 'newTagNames'>;

export interface NaturalInputDraftOptions {
  /** The title of the task being edited. Only what is typed after it is recognised. */
  initialText?: string;
  /** Loads the names that can be recognised. False for a field nobody is typing in. */
  isActive?: boolean;
}

export interface NaturalInputDraft {
  text: string;
  setText: (text: string) => void;
  parse: NaturalInputParse;
  /** Empty while the known names load, because any of the typed ones may exist. */
  newNames: NewNames;
  dismiss: (span: NaturalInputDismissal) => void;
  /** Back to `initialText`, or to an empty text without one. */
  reset: () => void;
  submission: () => NaturalInputSubmission;
}

export interface Reading {
  patch: Partial<NaturalInputFields>;
  /** Used only for fields no other span sets. */
  fallback?: Partial<NaturalInputFields>;
}

export interface Candidate extends Reading {
  start: number;
  end: number;
}

export type Matcher = (input: string, ctx: NaturalInputContext) => Candidate[];

export interface NaturalDatePattern {
  re: RegExp;
  resolve: (m: RegExpMatchArray) => Date | null;
  recurrence?: (m: RegExpMatchArray) => RecurrenceRule;
}
