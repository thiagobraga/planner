import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { parseNaturalInput } from '../../../utils/naturalInputParser';
import { NaturalInputHighlight } from '../NaturalInputHighlight';

const context = { locale: 'en' as const, today: new Date(2026, 11, 22), collectionNames: ['Calls'], archivedCollectionNames: [], dismissed: [] };

function renderHighlight(text: string) {
  const { container } = render(<NaturalInputHighlight text={text} spans={parseNaturalInput(text, context).spans} />);
  return container;
}

describe('NaturalInputHighlight', () => {
  it('repeats the text character by character, so it wraps like the field', () => {
    const text = '  call  anna tomorrow  with #mia ';
    expect(renderHighlight(text).textContent).toBe(text);
  });

  it('is hidden from assistive technology', () => {
    expect(renderHighlight('call anna tomorrow').firstChild).toHaveAttribute('aria-hidden', 'true');
  });
});
