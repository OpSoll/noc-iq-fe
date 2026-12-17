import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { CopyValueButton } from '@/components/shared/CopyValueButton';

/**
 * jsdom exposes `navigator.clipboard` through a getter, and user-event
 * installs its own clipboard stub on `setup()`, so the test clipboard is
 * redefined only after the user instance exists.
 */
function stubClipboard(writeText?: (value: string) => Promise<void>) {
  Object.defineProperty(navigator, 'clipboard', {
    value: writeText ? { writeText } : undefined,
    configurable: true,
  });
}

describe('CopyValueButton', () => {
  it('copies the provided value and confirms visually', async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    stubClipboard(writeText);

    render(
      <CopyValueButton value="whsec_ABCDEFGHIJKLMNOP" testId="copy-secret" />
    );

    await user.click(screen.getByTestId('copy-secret'));

    expect(writeText).toHaveBeenCalledWith('whsec_ABCDEFGHIJKLMNOP');
    await waitFor(() =>
      expect(screen.getByTestId('copy-secret')).toHaveTextContent(/copied/i)
    );
  });

  it('falls back to the legacy copy path when the clipboard API is absent', async () => {
    const user = userEvent.setup();
    stubClipboard(undefined);
    const execCommand = vi.fn().mockReturnValue(true);
    document.execCommand =
      execCommand as unknown as typeof document.execCommand;

    render(
      <CopyValueButton
        value="whsec_LEGACY"
        label="Copy secret"
        testId="copy-secret"
      />
    );

    await user.click(screen.getByTestId('copy-secret'));

    expect(execCommand).toHaveBeenCalledWith('copy');
    await waitFor(() =>
      expect(screen.getByTestId('copy-secret')).toHaveTextContent(/copied/i)
    );
  });

  it('renders a pending state without claiming a copy happened', () => {
    render(<CopyValueButton value="whsec_PENDING" testId="copy-secret" />);

    const button = screen.getByTestId('copy-secret');
    expect(button).toHaveTextContent(/copy/i);
    expect(button).toHaveAttribute('data-state', 'idle');
  });
});
