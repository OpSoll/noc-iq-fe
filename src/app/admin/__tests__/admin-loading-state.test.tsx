import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import AdminPage from '@/app/admin/page';

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllTimers();
  vi.useRealTimers();
});

describe('AdminPage — loading state (#1108)', () => {
  it('renders loading UI while admin summary request is pending', async () => {
    let resolveFetch: (value: Response) => void = () => {};
    const fetchMock = vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          resolveFetch = resolve;
        })
    );
    vi.stubGlobal('fetch', fetchMock);

    render(<AdminPage />);

    expect(screen.getByRole('status')).toHaveTextContent(
      'Loading admin data…'
    );
    expect(screen.getByRole('heading', { level: 1, name: 'Admin' })).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalled();

    resolveFetch(
      new Response(
        JSON.stringify({
          openDisputes: 2,
          errorBudgetRemaining: 80,
          waveStatus: 'Open',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    await waitFor(() => {
      expect(screen.queryByText('Loading admin data…')).not.toBeInTheDocument();
    });
    expect(screen.getByText('2')).toBeInTheDocument();
  });

  it('cleans up the pending request on unmount', () => {
    const abortSpy = vi.fn();
    vi.stubGlobal(
      'fetch',
      vi.fn((_url: string, init?: RequestInit) => {
        const signal = init?.signal;
        if (signal) {
          signal.addEventListener('abort', abortSpy);
        }
        return new Promise(() => {});
      })
    );

    const { unmount } = render(<AdminPage />);
    expect(screen.getByRole('status')).toHaveTextContent(
      'Loading admin data…'
    );
    unmount();
    expect(abortSpy).toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });
});
