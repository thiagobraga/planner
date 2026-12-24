import type { KeyboardEventHandler, Ref } from 'react';
import type { NaturalInputSubmission } from './naturalInput';

export interface TaskAddInputProps {
  /** If the promise rejects, the text comes back with an error line under it. */
  onCreate: (submission: NaturalInputSubmission) => Promise<unknown>;
  inputRef?: Ref<HTMLDivElement>;
  /** Replaces the handler that leaves the field on Escape, so it has to do that too. */
  onKeyDown?: KeyboardEventHandler<HTMLDivElement>;
}
