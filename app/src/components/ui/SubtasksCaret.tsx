import { ChevronRight } from 'lucide-react';
import { NO_DRAG_ATTR } from '../dnd/sensors';
import type { SubtasksCaretProps } from '../../types/ui';

/** Shows or hides a task's subtasks; its press never drags, opens details or reaches the row's keys. */
export function SubtasksCaret({ expanded, label, onToggle, controls, className = '' }: SubtasksCaretProps) {
  return (
    <button
      type="button"
      {...{ [NO_DRAG_ATTR]: '' }}
      className={`flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-xs border-0 bg-transparent p-0 text-ink-light hover:text-ink ${className}`}
      aria-label={label}
      aria-expanded={expanded}
      aria-controls={controls}
      onClick={(event) => {
        event.stopPropagation();
        onToggle();
      }}
      onDoubleClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        if (event.key === ' ' || event.key === 'Enter') event.stopPropagation();
      }}
    >
      <ChevronRight aria-hidden="true" size={16} strokeWidth={1.5} className={expanded ? 'rotate-90' : ''} />
    </button>
  );
}
