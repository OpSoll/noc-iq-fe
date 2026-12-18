import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { EmptyState } from '../empty-state';

describe('EmptyState', () => {
  it('renders the title and description', () => {
    render(
      <EmptyState title="No results" description="Try changing your filters." />
    );

    expect(
      screen.getByRole('heading', { name: 'No results' })
    ).toBeInTheDocument();
    expect(screen.getByText('Try changing your filters.')).toBeInTheDocument();
  });

  it('renders without optional content when only a title is provided', () => {
    render(<EmptyState title="Nothing here" />);

    expect(
      screen.getByRole('heading', { name: 'Nothing here' })
    ).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
