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

import LoginPage from '@/app/login/page';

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

describe('LoginPage — loading state (#1104)', () => {
  it('shows the loading UI while the login request is pending', async () => {
    let resolvePost: (value: unknown) => void = () => {};
    mockPost.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolvePost = resolve;
        })
    );

    render(<LoginPage />);

    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'user@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'secret-password' },
    });
    fireEvent.submit(
      screen.getByRole('button', { name: 'Sign in' }).closest('form')!
    );

    // Loading label appears and the control is disabled while pending.
    const pendingButton = await screen.findByRole('button', {
      name: 'Signing in…',
    });
    expect(pendingButton).toBeDisabled();
    expect(mockPost).toHaveBeenCalledTimes(1);

    resolvePost({});
    await waitFor(() => {
      expect(mockPush).toHaveBeenCalledWith('/');
    });
  });

  it('cleans up without leaving a stuck loading state after unmount', async () => {
    mockPost.mockImplementation(() => new Promise(() => {})); // never resolves

    const { unmount } = render(<LoginPage />);
    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'user@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'secret-password' },
    });
    fireEvent.submit(
      screen.getByRole('button', { name: 'Sign in' }).closest('form')!
    );
    expect(
      await screen.findByRole('button', { name: 'Signing in…' })
    ).toBeInTheDocument();

    unmount();
    // After unmount + timer cleanup, no leftover pending timers.
    expect(vi.getTimerCount()).toBe(0);
  });
});
