import { Fragment } from 'react';
import type { NaturalInputHighlightProps } from '../../types/naturalInputField';

/**
 * Tint behind the recognised words. It repeats the whole text, transparent and
 * with the wrapping rules of the field on top of it, so every word lands where
 * the field draws it. A mark's margin takes back its padding for the same reason.
 */
export function NaturalInputHighlight({ text, spans }: NaturalInputHighlightProps) {
  if (spans.length === 0) return null;

  return (
    <div aria-hidden="true" className="editable-text pointer-events-none absolute inset-0 select-none text-transparent">
      {spans.map(({ start, end }, i) => (
        <Fragment key={start}>
          {text.slice(spans[i - 1]?.end ?? 0, start)}
          <mark className="-mx-px rounded-[3px] bg-border-subtle/70 px-px py-0.5 text-inherit">{text.slice(start, end)}</mark>
        </Fragment>
      ))}
      {text.slice(spans[spans.length - 1].end)}
    </div>
  );
}
