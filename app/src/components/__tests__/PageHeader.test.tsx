import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { PageHeader } from '../PageHeader';

describe('PageHeader', () => {
  it('renders the title as the h1, with its actions', () => {
    render(<PageHeader title="Daily" actions={<button>Today</button>} />);
    expect(screen.getByRole('heading', { level: 1, name: 'Daily' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Today' })).toBeInTheDocument();
  });

  it('renders a custom node title (e.g. a breadcrumb trail)', () => {
    render(<PageHeader title={<><span>Work</span><span>Sub-project</span></>} />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('WorkSub-project');
  });
});
