import type { DayState, HabitDotProps } from '../../types/habits';
import { useCheckboxStore } from '../../stores/checkboxStore';
import { CheckboxMark } from '../ui/Checkbox';

// The single source of truth for how a habit day looks, shared by the timeline
// and the calendar so a parent habit reads identically in both.
//
//   empty - outline only
//   half  - bottom half filled, for a parent whose sub-habits are partly done
//   full  - solid
export function HabitDot({ state, size = 8, interactive = false }: HabitDotProps) {
  const showCheckboxes = useCheckboxStore((s) => s.enabled);
  if (showCheckboxes) {
    return (
      <span aria-hidden="true" className="habit-dot habit-dot-checkbox absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 flex">
        <CheckboxMark checked={state === 'full'} mixed={state === 'half'} />
      </span>
    );
  }

  const base = 'habit-dot absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full';
  const hover = interactive ? ' transition-colors group-hover:border-transparent group-hover:bg-border-subtle/50' : '';

  if (state === 'full') {
    return (
      <span
        aria-hidden="true"
        className={`${base} habit-dot-full`}
        style={{ width: size, height: size, background: 'var(--color-ink-lighter)' }}
      />
    );
  }

  if (state === 'half') {
    return (
      <span
        aria-hidden="true"
        className={`${base} habit-dot-half border`}
        style={{
          width: size,
          height: size,
          borderColor: 'var(--color-border-subtle)',
          background: 'linear-gradient(to top, var(--color-ink-lighter) 50%, transparent 50%)',
        }}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className={`${base} habit-dot-empty border${hover}`}
      style={{ width: size, height: size, borderColor: 'var(--color-border-subtle)' }}
    />
  );
}

/** Small muted dot for future habit timeline days (non-interactive, like a task bullet). */
export function HabitFutureDot() {
  return (
    <span
      aria-hidden="true"
      className="habit-dot habit-dot-future absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full"
      style={{ width: 4, height: 4, background: 'var(--color-ink-lighter)', opacity: 0.5 }}
    />
  );
}

// aria-pressed is a boolean, so a partially complete parent needs the tri-state
// checkbox role to be announced correctly.
export function dotAriaProps(state: DayState) {
  return state === 'half'
    ? ({ role: 'checkbox', 'aria-checked': 'mixed' } as const)
    : ({ role: 'checkbox', 'aria-checked': state === 'full' } as const);
}
