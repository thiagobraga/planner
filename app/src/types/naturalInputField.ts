import type { KeyboardEventHandler, Ref } from 'react';
import type { NaturalInputParse, NaturalInputSpan, NaturalInputSubmission } from './naturalInput';

export interface NaturalInputHighlightProps {
  text: string;
  spans: NaturalInputSpan[];
}

export interface NaturalInputChipRowProps {
  parse: NaturalInputParse;
  /** Typed tags that no label matches yet. */
  newTagNames: string[];
  isEditing: boolean;
  /** Gets every span behind the pill. */
  onRemove: (spans: NaturalInputSpan[]) => void;
  className?: string;
}

/** `button` is a call to the handle's `submit`. */
export type NaturalInputSubmitTrigger = 'enter' | 'blur' | 'button';

export interface NaturalInputFieldHandle {
  submit: () => void;
  /** Replaces the text, for keys that rewrite it such as a leading '-'. */
  setText: (text: string) => void;
}

export interface NaturalInputFieldProps {
  ref?: Ref<NaturalInputFieldHandle>;
  /** The editable element, for focus and caret work. */
  fieldRef?: Ref<HTMLDivElement>;
  label: string;
  placeholder?: string;
  /** Font size, line height and colour. */
  textClassName: string;
  /** Classes other code finds the field by, such as `task-add-input`. */
  fieldClassName?: string;
  /** `focused` shows the row only with focus in the field and something recognised. */
  showChips: 'always' | 'focused';
  /** Focuses the field on mount, caret at the end. */
  autoFocus?: boolean;
  /**
   * The title being edited, '' included. Leave it out for a new task. An edit
   * keeps its text after a submit, and submits an empty text too.
   */
  initialText?: string;
  submitOnBlur?: boolean;
  /** If the promise rejects, the text comes back unless something else was typed. */
  onSubmit: (submission: NaturalInputSubmission, trigger: NaturalInputSubmitTrigger) => void | Promise<unknown>;
  onTextChange?: (text: string) => void;
  /** Runs before Enter submits. */
  onKeyDown?: KeyboardEventHandler<HTMLDivElement>;
}
