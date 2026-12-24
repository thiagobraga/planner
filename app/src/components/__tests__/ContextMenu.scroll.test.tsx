import { afterEach, describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ContextMenu } from '../ui/ContextMenu';

const rows = Array.from({ length: 40 }, (_, i) => ({ type: 'item' as const, label: `Row ${i + 1}` }));

const scrollerOf = (menu: HTMLElement) => menu.querySelector<HTMLElement>('.ui-context-menu-scroll')!;

describe('ContextMenu scrolling', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    delete (Element.prototype as Partial<Element>).scrollIntoView;
  });

  it('caps the first level at the viewport and keeps the caret outside the scrolling area', () => {
    render(<ContextMenu items={rows} position={{ x: 10, y: 10 }} onClose={vi.fn()} />);
    const menu = screen.getByRole('menu');
    const scroller = scrollerOf(menu);

    expect(menu).toHaveClass('max-h-[calc(100dvh-16px)]', 'flex-col');
    expect(scroller).toHaveClass('min-h-0', 'overflow-y-auto');
    expect(scroller).toContainElement(screen.getByText('Row 40'));
    expect(scroller.querySelector('.ui-context-menu-caret')).toBeNull();
    expect(menu.querySelector('.ui-context-menu-caret')).not.toBeNull();
  });

  it('scrolls the highlighted item into view on arrow navigation', () => {
    const scrolled: string[] = [];
    Element.prototype.scrollIntoView = function (this: Element) {
      scrolled.push(this.textContent ?? '');
    };
    render(<ContextMenu items={rows} position={{ x: 10, y: 10 }} onClose={vi.fn()} />);
    const menu = screen.getByRole('menu');

    fireEvent.keyDown(menu, { key: 'ArrowDown' });
    fireEvent.keyDown(menu, { key: 'ArrowDown' });
    fireEvent.keyDown(menu, { key: 'ArrowUp' });

    expect(scrolled).toEqual(['Row 2', 'Row 3', 'Row 2']);
  });

  it('keeps an open submenu beside its item while the first level scrolls', () => {
    let itemTop = 200;
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      if (this.matches('.ui-context-menu-scroll')) return new DOMRect(10, 100, 180, 300);
      if (this.getAttribute('data-index') === '0') return new DOMRect(14, itemTop, 172, 24);
      return new DOMRect(0, 0, 0, 0);
    });
    vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(800);
    vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(1200);
    const items = [{ type: 'item' as const, label: 'Move', submenu: [{ type: 'item' as const, label: 'Child' }] }];
    render(<ContextMenu items={items} position={{ x: 10, y: 100 }} onClose={vi.fn()} />);
    fireEvent.click(screen.getByText('Move'));
    const [root, submenu] = screen.getAllByRole('menu');
    expect(submenu.style.top).toBe('196px');

    itemTop = 140;
    fireEvent.scroll(scrollerOf(root));
    expect(submenu.style.top).toBe('136px');

    // Scrolled out of sight: the submenu stays at the edge of the visible area.
    itemTop = 20;
    fireEvent.scroll(scrollerOf(root));
    expect(submenu.style.top).toBe('96px');
  });
});
