import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mockPush = vi.fn();
const mockRefresh = vi.fn();
const mockPost = vi.fn();

vi.mock('@/lib/api', () => ({
  api: { post: (...args: unknown[]) => mockPost(...args) },
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush, refresh: mockRefresh }),
}));

vi.mock('@/components/auth/PasswordStrength', () => ({
  default: () => null,
}));
vi.mock('@/components/auth/PasswordValidation', () => ({
  default: () => null,
}));
vi.mock('@/hooks/usePasswordValidation', () => ({
  default: () => ({
    password_strength: 5,
    validation_result: {
      minLength: true,
      hasUpper: true,
      hasLower: true,
      hasNumber: true,
      hasSpecial: true,
    },
    isStrong: true,
  }),
}));

import RegisterPage from '@/app/register/page';

beforeEach(() => {
  mockPush.mockReset();
  mockRefresh.mockReset();
  mockPost.mockReset();
  vi.useFakeTimers({ shouldAdvanceTime: true });
});

afterEach(() => {
  cleanup();
  vi.clearAllTimers();
  vi.useRealTimers();
});

function fillValidForm() {
  fireEvent.change(screen.getByLabelText('Email'), {
    target: { value: 'new@example.com' },
  });
  fireEvent.change(screen.getByLabelText('Password', { exact: true }), {
    target: { value: 'Secret123!' },
  });
  fireEvent.change(screen.getByLabelText('Confirm password'), {
    target: { value: 'Secret123!' },
  });
}

describe('RegisterPage — loading state (#1106)', () => {
  it('shows the loading UI while registration requests are pending', async () => {
    let resolvePost: (value: unknown) => void = () => {};
    mockPost.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolvePost = resolve;
        })
    );

    render(<RegisterPage />);
    fillValidForm();

    fireEvent.submit(
      screen.getByRole('button', { name: /create account/i }).closest('form')!
    );

    const pendingButton = await screen.findByRole('button', {
      name: 'Creating account…',
    });
    expect(pendingButton).toBeDisabled();
    expect(mockPost).toHaveBeenCalled();

    resolvePost({});
    // Allow the chained login call if present.
    resolvePost({});
    await waitFor(() => {
      expect(mockPush).toHaveBeenCalledWith('/');
    });
  });

  it('cleans up pending work on unmount', async () => {
    mockPost.mockImplementation(() => new Promise(() => {}));

    const { unmount } = render(<RegisterPage />);
    fillValidForm();
    fireEvent.submit(
      screen.getByRole('button', { name: /create account/i }).closest('form')!
    );

    await waitFor(() => {
      expect(mockPost).toHaveBeenCalled();
    });

    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
