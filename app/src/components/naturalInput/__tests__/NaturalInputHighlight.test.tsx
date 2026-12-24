import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { parseNaturalInput } from '../../../utils/naturalInputParser';
import { NaturalInputHighlight } from '../NaturalInputHighlight';

const context = { locale: 'en' as const, today: new Date(2026, 11, 22), collectionNames: ['Calls'], archivedCollectionNames: [], dismissed: [] };

function renderHighlight(text: string) {
  const { container } = render(<NaturalInputHighlight text={text} spans={parseNaturalInput(text, context).spans} />);
  return { container, tinted: [...container.querySelectorAll('mark')].map((mark) => mark.textContent) };
}

describe('NaturalInputHighlight', () => {
  it('tints each recognised part on its own and leaves the other words alone', () => {
    const { tinted } = renderHighlight('call anna on friday at 6 pm @calls !!');
    expect(tinted).toEqual(['on friday', 'at 6 pm', '@calls', '!!']);
  });

  it('repeats the text character by character, so it wraps like the field', () => {
    const text = '  call  anna tomorrow  with #mia ';
    expect(renderHighlight(text).container.textContent).toBe(text);
  });

  it('is hidden from assistive technology', () => {
    expect(renderHighlight('call anna tomorrow').container.firstChild).toHaveAttribute('aria-hidden', 'true');
  });

  it('renders nothing when no word is recognised', () => {
    expect(renderHighlight('call anna').container).toBeEmptyDOMElement();
  });
});
