import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest';
import { HelpPage } from '../HelpPage';

beforeAll(() => {
  vi.stubGlobal(
    'IntersectionObserver',
    vi.fn(function () {
      const instance = {
        observe: vi.fn(),
        disconnect: vi.fn(),
        unobserve: vi.fn(),
      };
      return instance;
    }),
  );
});

afterAll(() => {
  vi.unstubAllGlobals();
});

describe('HelpPage (smoke)', () => {
  it('renders the header, every help section and the table of contents', () => {
    render(<HelpPage />);

    expect(screen.getByText('Help')).toBeInTheDocument();
    expect(screen.getByText('On This Page')).toBeInTheDocument();
    for (const name of ['Welcome', 'Getting Started', 'Views', 'Habits', 'Settings', 'Smart Date Recognition', 'Keyboard Shortcuts']) {
      expect(screen.getByRole('link', { name })).toBeInTheDocument();
      expect(screen.getAllByText(name).length).toBeGreaterThanOrEqual(2);
    }
  });

  it('lists supported smart date recognition phrases', () => {
    render(<HelpPage />);

    expect(screen.getByText(/every day - recurring daily/)).toBeInTheDocument();
    expect(screen.getByText(/every monday.*recurring weekly on that weekday/)).toBeInTheDocument();
  });

  it('renders keyboard shortcut table', () => {
    render(<HelpPage />);

    const qKeys = screen.getAllByText('Q');
    expect(qKeys.length).toBeGreaterThan(0);
    expect(screen.getByText('Quick add task')).toBeInTheDocument();
    expect(screen.getByText('Search')).toBeInTheDocument();
    expect(screen.getByText('Toggle help dialog')).toBeInTheDocument();
  });

  it('scrolls to section when TOC link is clicked', async () => {
    render(<HelpPage />);

    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;

    const settingsLinks = screen.getAllByRole('link', { name: 'Settings' });
    const tocLink = settingsLinks[0];
    fireEvent.click(tocLink);

    await waitFor(() => expect(scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth' }));
  });
});
