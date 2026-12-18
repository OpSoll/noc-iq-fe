import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import GlobalError from '@/app/error';

describe('GlobalError (app/error.tsx)', () => {
  it('renders error message and invokes reset on Try again', async () => {
    const user = userEvent.setup();
    const reset = vi.fn();
    const consoleErrorSpy = vi
      .spyOn(console, 'error')
      .mockImplementation(() => {});
    const consoleGroupSpy = vi
      .spyOn(console, 'group')
      .mockImplementation(() => {});
    const consoleGroupEndSpy = vi
      .spyOn(console, 'groupEnd')
      .mockImplementation(() => {});

    render(<GlobalError error={new Error('Boom failure')} reset={reset} />);

    expect(screen.getByText('Something went wrong')).toBeInTheDocument();
    expect(screen.getByText('Boom failure')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(reset).toHaveBeenCalledTimes(1);

    consoleErrorSpy.mockRestore();
    consoleGroupSpy.mockRestore();
    consoleGroupEndSpy.mockRestore();
  });

  it('falls back to default description when error message is empty', () => {
    const consoleErrorSpy = vi
      .spyOn(console, 'error')
      .mockImplementation(() => {});
    const consoleGroupSpy = vi
      .spyOn(console, 'group')
      .mockImplementation(() => {});
    const consoleGroupEndSpy = vi
      .spyOn(console, 'groupEnd')
      .mockImplementation(() => {});

    render(<GlobalError error={new Error('')} reset={vi.fn()} />);

    expect(
      screen.getByText('An unexpected error occurred while loading this page.')
    ).toBeInTheDocument();

    consoleErrorSpy.mockRestore();
    consoleGroupSpy.mockRestore();
    consoleGroupEndSpy.mockRestore();
  });
});
