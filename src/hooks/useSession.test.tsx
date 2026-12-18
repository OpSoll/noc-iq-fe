import { ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { SessionProvider } from '@/providers/session';
import { useSession } from '@/hooks/useSession';

const mockGet = vi.fn();
const mockPost = vi.fn();

let storedAccessToken: string | null = null;

vi.mock('@/lib/api', () => ({
  api: {
    get: (...args: unknown[]) => mockGet(...args),
    post: (...args: unknown[]) => mockPost(...args),
  },
  getAccessToken: () => storedAccessToken,
  getRefreshToken: () => null,
  setTokens: (access: string) => {
    storedAccessToken = access;
  },
  clearTokens: () => {
    storedAccessToken = null;
  },
}));

const USER = {
  id: 'u1',
  email: 'ops@example.com',
  role: 'admin',
} as const;

function wrapper({ children }: { children: ReactNode }) {
  return <SessionProvider>{children}</SessionProvider>;
}

describe('useSession edge cases (#1134)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    storedAccessToken = null;
    sessionStorage.clear();
    mockGet.mockReset();
    mockPost.mockReset();
  });

  it('stays in the loading state while the bootstrap request is in flight', () => {
    storedAccessToken = 'token-pending';
    mockGet.mockImplementation(() => new Promise(() => undefined));
    const { result } = renderHook(() => useSession(), { wrapper });
    expect(result.current.state).toBe('loading');
    expect(result.current.user).toBeNull();
    expect(result.current.isAuthenticated).toBe(false);
  });

  it('becomes unauthenticated when no access token exists', async () => {
    const { result } = renderHook(() => useSession(), { wrapper });
    await waitFor(() => expect(result.current.state).toBe('unauthenticated'));
    expect(mockGet).not.toHaveBeenCalled();
    expect(result.current.isAuthenticated).toBe(false);
  });

  it('bootstraps into the authenticated state with the current user', async () => {
    storedAccessToken = 'token-1';
    mockGet.mockResolvedValue({ data: USER });

    const { result } = renderHook(() => useSession(), { wrapper });

    await waitFor(() => expect(result.current.state).toBe('authenticated'));
    expect(result.current.user).toEqual(USER);
    expect(result.current.isAuthenticated).toBe(true);
  });

  it('storeSession authenticates without touching the network', async () => {
    const { result } = renderHook(() => useSession(), { wrapper });

    act(() => {
      result.current.storeSession('access-1', 'refresh-1', USER);
    });

    await waitFor(() => expect(result.current.state).toBe('authenticated'));
    expect(result.current.user).toEqual(USER);
    expect(mockGet).not.toHaveBeenCalled();
    expect(storedAccessToken).toBe('access-1');
  });

  it('resets to unauthenticated when the bootstrap request fails', async () => {
    storedAccessToken = 'token-1';
    mockGet.mockRejectedValue(new Error('401'));

    const { result } = renderHook(() => useSession(), { wrapper });

    await waitFor(() => expect(result.current.state).toBe('unauthenticated'));
    expect(result.current.user).toBeNull();
    expect(storedAccessToken).toBeNull();
  });

  it('refreshSession recovers an authenticated session after a failure', async () => {
    storedAccessToken = 'token-1';
    mockGet.mockRejectedValueOnce(new Error('503'));
    mockGet.mockResolvedValue({ data: USER });

    const { result } = renderHook(() => useSession(), { wrapper });

    await waitFor(() => expect(result.current.state).toBe('unauthenticated'));

    storedAccessToken = 'token-2';
    await result.current.refreshSession();

    await waitFor(() => expect(result.current.state).toBe('authenticated'));
    expect(result.current.user).toEqual(USER);
  });

  it('logout clears the session even when the logout request fails', async () => {
    storedAccessToken = 'token-1';
    mockGet.mockResolvedValue({ data: USER });
    mockPost.mockRejectedValue(new Error('network down'));

    const { result } = renderHook(() => useSession(), { wrapper });

    await waitFor(() => expect(result.current.state).toBe('authenticated'));

    await result.current.logout();

    await waitFor(() => expect(result.current.state).toBe('unauthenticated'));
    expect(result.current.user).toBeNull();
    expect(result.current.isAuthenticated).toBe(false);
    expect(storedAccessToken).toBeNull();
  });
});
