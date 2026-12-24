import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DateDisplayContext } from '../../../contexts/DateDisplayContext';
import type { NaturalInputSpan } from '../../../types/naturalInput';
import type { NaturalInputChipRowProps } from '../../../types/naturalInputField';
import { parseNaturalInput } from '../../../utils/naturalInputParser';
import { NaturalInputChipRow } from '../NaturalInputChipRow';

const NOTHING_NEW = { newTagNames: [] };

const SLOT_NAMES = ['Date', 'Time', 'Duration', 'Deadline', 'Collection', 'Tag', 'Priority', 'Repeat'];

function renderRow(text: string, props: Partial<NaturalInputChipRowProps> = {}) {
  const parse = parseNaturalInput(text, { locale: 'en', today: new Date(), collectionNames: ['Work'], archivedCollectionNames: [], dismissed: [] });
  const onRemove = vi.fn<(spans: NaturalInputSpan[]) => void>();
  render(<NaturalInputChipRow parse={parse} newNames={NOTHING_NEW} onRemove={onRemove} {...props} />);
  return { row: screen.getByRole('group', { name: 'Recognized in the text' }), onRemove };
}

const readings = (row: HTMLElement) => [...row.children].map((slot) => slot.textContent);

describe('NaturalInputChipRow', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 22, 14, 5) });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('keeps eight empty slots in a fixed order when nothing is recognised', () => {
    const { row } = renderRow('call anna');

    expect([...row.children].map((slot) => slot.getAttribute('title'))).toEqual(SLOT_NAMES);
    expect(readings(row)).toEqual(Array(8).fill(''));
    expect(within(row).queryByRole('button')).not.toBeInTheDocument();
  });

  it('fills every slot with the value the task row will show', () => {
    const { row } = renderRow('review budget every monday at 9am for 30min by fri @work #finance p1');

    expect(readings(row)).toEqual([
      'Date: 12/28',
      'Time: 09:00',
      'Duration: 30m',
      'Deadline: 12/25',
      'Collection: Work',
      'Tag: finance',
      'Priority: P1',
      'Repeat: Mon',
    ]);
    expect(within(row).getByText('Mon').closest('[title]')).toHaveAttribute('title', 'Every week on Monday');
  });

  it('shows the hour of a deadline', () => {
    const { row } = renderRow('send report by friday at 5pm');
    expect(within(row).getByText('12/25 17:00')).toBeInTheDocument();
  });

  it('follows the date format chosen in the settings', () => {
    render(
      <DateDisplayContext value="text">
        <NaturalInputChipRow
          parse={parseNaturalInput('call anna tomorrow', {
            locale: 'en', today: new Date(), collectionNames: [], archivedCollectionNames: [], dismissed: [],
          })}
          newNames={NOTHING_NEW}
          onRemove={vi.fn()}
        />
      </DateDisplayContext>,
    );
    expect(screen.getByText('Dec 23')).toBeInTheDocument();
  });

  it('leaves the date slot empty for a time typed alone, because the place may set another day', () => {
    const { row } = renderRow('lunch at 1pm');
    expect(readings(row).slice(0, 2)).toEqual(['', 'Time: 13:00']);
  });

  it('gives each tag its own pill, spelled as the label is stored', () => {
    const { row } = renderRow('buy soap #home #bem-estar');
    expect(readings(row)).toEqual(expect.arrayContaining(['Tag: home', 'Tag: bem_estar']));
    expect(within(row).getByRole('button', { name: 'Remove tag home' })).toBeInTheDocument();
    expect(within(row).getByRole('button', { name: 'Remove tag bem_estar' })).toBeInTheDocument();
  });

  it('marks the names that do not exist yet, and only those', () => {
    const { row } = renderRow('buy soap @Garden #home #bem-estar', {
      newNames: { newCollectionName: 'Garden', newTagNames: ['bem-estar'] },
    });
    expect(readings(row)).toEqual(expect.arrayContaining(['New collection: Garden', 'Tag: home', 'New tag: bem_estar']));

    const marked = [...row.querySelectorAll('.lucide-plus')].map((plus) => plus.nextElementSibling?.textContent);
    expect(marked).toEqual(['Garden', 'bem_estar']);
    expect(within(row).getByText('Garden').closest('[title]')).toHaveAttribute('title', 'New collection');
  });

  it.each([
    ['call anna tomorrow', 'Remove date', ['tomorrow']],
    ['call anna every friday', 'Remove repeat', ['every friday']],
    ['call anna every friday', 'Remove date', ['every friday']],
    ['call anna tomorrow every friday', 'Remove date', ['tomorrow']],
    ['pay !! rent p1', 'Remove priority', ['!!', 'p1']],
    ['buy soap #saude #home #Saúde', 'Remove tag saude', ['#saude', '#Saúde']],
    ['buy soap @garden', 'Remove collection', ['@garden']],
  ])('"%s": %s hands back %j', (text, button, words) => {
    const { onRemove } = renderRow(text);
    fireEvent.click(screen.getByRole('button', { name: button }));
    expect(onRemove.mock.lastCall?.[0].map((span) => span.text)).toEqual(words);
  });

  it('keeps focus where it is when any part of the row is pressed', () => {
    const { row } = renderRow('call anna tomorrow');
    expect(fireEvent.mouseDown(screen.getByRole('button', { name: 'Remove date' }))).toBe(false);
    expect(fireEvent.mouseDown(row)).toBe(false);
  });
});
