import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { typeText } from '../../test/editableText';
import { renderWithProviders } from '../../test/render';
import { TaskAddInput } from '../TaskAddInput';

describe('TaskAddInput', () => {
  // The add field asks for collections and labels; what they answer does not matter here.
  beforeEach(() => vi.stubGlobal('fetch', () => new Promise(() => {})));
  afterEach(() => vi.unstubAllGlobals());

  it('Escape blurs the field and saves a non-empty draft', async () => {
    const onCreate = vi.fn().mockResolvedValue(undefined);
    renderWithProviders(<TaskAddInput onCreate={onCreate} />);
    const box = screen.getByRole('textbox');
    act(() => box.focus());
    typeText(box, 'buy milk');
    fireEvent.keyDown(box, { key: 'Escape' });
    expect(box).not.toHaveFocus();
    await waitFor(() => expect(onCreate).toHaveBeenCalledWith(expect.objectContaining({ title: 'buy milk' })));
  });

  it('Escape on an empty field only blurs', () => {
    const onCreate = vi.fn().mockResolvedValue(undefined);
    renderWithProviders(<TaskAddInput onCreate={onCreate} />);
    const box = screen.getByRole('textbox');
    act(() => box.focus());
    fireEvent.keyDown(box, { key: 'Escape' });
    expect(box).not.toHaveFocus();
    expect(onCreate).not.toHaveBeenCalled();
  });
});
