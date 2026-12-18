import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { RouteErrorState } from '../route-state';

describe('RouteErrorState', () => {
  it('renders the error title and description by default', () => {
    render(
      <RouteErrorState
        title="Unable to load repository"
        description="Please try again later."
      />
    );

    expect(
      screen.getByRole('heading', { name: 'Unable to load repository' })
    ).toBeInTheDocument();
    expect(screen.getByText('Please try again later.')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('renders and handles an optional secondary action without a primary action', async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();

    render(
      <RouteErrorState
        title="Request failed"
        description="Refresh to try again."
        secondaryAction={{ label: 'Refresh', onClick }}
      />
    );

    await user.click(screen.getByRole('button', { name: 'Refresh' }));

    expect(onClick).toHaveBeenCalledOnce();
    expect(
      screen.queryByRole('button', { name: 'Retry' })
    ).not.toBeInTheDocument();
  });
});
