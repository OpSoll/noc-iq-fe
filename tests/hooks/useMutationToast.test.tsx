import { vi, describe, it, expect, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ReactNode } from 'react';
import { useMutationToast } from '@/hooks/useMutationToast';

const mockToast = vi.fn();

vi.mock('@/components/ui/toast', () => ({
  useToast: () => mockToast,
}));

function makeWrapper(client: QueryClient) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
  };
}

let client: QueryClient;

describe('useMutationToast', () => {
  beforeEach(() => {
    client = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    });
    mockToast.mockClear();
  });

  it('shows success toast on successful mutation', async () => {
    const { result } = renderHook(
      () =>
        useMutationToast({
          mutationFn: async () => 'done',
          successMessage: 'Operation completed',
        }),
      { wrapper: makeWrapper(client) }
    );

    await act(async () => {
      result.current.mutate();
    });

    expect(mockToast).toHaveBeenCalledWith('Operation completed', 'success');
  });

  it('shows error toast on failed mutation', async () => {
    const { result } = renderHook(
      () =>
        useMutationToast({
          mutationFn: async () => {
            throw new Error('Something broke');
          },
          errorMessage: 'Custom error message',
        }),
      { wrapper: makeWrapper(client) }
    );

    await act(async () => {
      result.current.mutate(undefined as never);
    });

    expect(mockToast).toHaveBeenCalledWith('Custom error message', 'error');
  });

  it('calls user-provided onSuccess callback', async () => {
    const userOnSuccess = vi.fn();

    const { result } = renderHook(
      () =>
        useMutationToast({
          mutationFn: async () => 'result',
          successMessage: 'Done',
          onSuccess: userOnSuccess,
        }),
      { wrapper: makeWrapper(client) }
    );

    await act(async () => {
      result.current.mutate();
    });

    expect(userOnSuccess).toHaveBeenCalledWith(
      'result',
      undefined,
      undefined,
      expect.anything()
    );
  });
});

// #1135 — failure/reset edge paths for the toast-wrapped mutation
describe('useMutationToast edge cases (#1135)', () => {
  beforeEach(() => {
    client = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    });
    mockToast.mockClear();
  });

  it('starts idle, reports success, and reset() returns it to idle', async () => {
    const { result } = renderHook(
      () => useMutationToast({ mutationFn: async () => 'ok' }),
      { wrapper: makeWrapper(client) }
    );

    expect(result.current.isIdle).toBe(true);

    await act(async () => {
      result.current.mutate();
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(mockToast).toHaveBeenCalledWith(
      'Action completed successfully',
      'success'
    );

    act(() => {
      result.current.reset();
    });

    await waitFor(() => expect(result.current.isIdle).toBe(true));
    expect(result.current.isSuccess).toBe(false);
  });

  it('appends the retry hint only when no custom error message is given', async () => {
    const { result } = renderHook(
      () =>
        useMutationToast<string>({
          mutationFn: async () => {
            throw new Error('Network down');
          },
        }),
      { wrapper: makeWrapper(client) }
    );

    await act(async () => {
      result.current.mutate(undefined as never);
    });

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(mockToast).toHaveBeenCalledWith(
      'Network down (click Retry to try again)',
      'error'
    );
  });

  it('suppresses the retry hint when a custom error message is supplied', async () => {
    const { result } = renderHook(
      () =>
        useMutationToast({
          mutationFn: async () => {
            throw new Error('boom');
          },
          errorMessage: 'Custom failure',
        }),
      { wrapper: makeWrapper(client) }
    );

    await act(async () => {
      result.current.mutate(undefined as never);
    });

    expect(mockToast).toHaveBeenCalledWith('Custom failure', 'error');
  });

  it('formats the success action link into the toast message', async () => {
    const { result } = renderHook(
      () =>
        useMutationToast({
          mutationFn: async () => 'saved',
          successMessage: 'Webhook saved',
          successAction: { label: 'View', href: '/webhooks' },
        }),
      { wrapper: makeWrapper(client) }
    );

    await act(async () => {
      result.current.mutate();
    });

    expect(mockToast).toHaveBeenCalledWith(
      'Webhook saved — View: /webhooks',
      'success'
    );
  });

  it('calls the user-provided onError callback after the toast fires', async () => {
    const userOnError = vi.fn();
    const { result } = renderHook(
      () =>
        useMutationToast({
          mutationFn: async () => {
            throw new Error('nope');
          },
          onError: userOnError,
        }),
      { wrapper: makeWrapper(client) }
    );

    await act(async () => {
      result.current.mutate(undefined as never);
    });

    expect(userOnError).toHaveBeenCalled();
    expect(mockToast).toHaveBeenCalled();
  });
});
