import { vi, describe, it, expect, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ReactNode } from 'react';
import { useSlaConfig, useUpdateSlaConfig } from '@/hooks/useSlaConfig';

const mockGet = vi.fn();
const mockPut = vi.fn();

vi.mock('@/lib/api', () => ({
  api: {
    get: (...args: unknown[]) => mockGet(...args),
    put: (...args: unknown[]) => mockPut(...args),
  },
}));

function makeWrapper(client: QueryClient) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
}

function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  });
}

describe('useSlaConfig hooks', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns sorted config on initial success', async () => {
    mockGet.mockResolvedValueOnce({
      data: {
        low: { threshold_minutes: 120, penalty_per_minute: 1, reward_base: 5 },
        critical: { threshold_minutes: 15, penalty_per_minute: 10, reward_base: 50 },
        medium: { threshold_minutes: 60, penalty_per_minute: 3, reward_base: 10 },
        high: { threshold_minutes: 30, penalty_per_minute: 5, reward_base: 20 },
      },
    });

    const client = createQueryClient();
    const { result } = renderHook(() => useSlaConfig(), { wrapper: makeWrapper(client) });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.map((c) => c.severity)).toEqual([
      'critical',
      'high',
      'medium',
      'low',
    ]);
    expect(mockGet).toHaveBeenCalledWith('/sla/config');
  });

  it('updates cached config on successful mutation', async () => {
    mockGet.mockResolvedValueOnce({
      data: {
        critical: { threshold_minutes: 15, penalty_per_minute: 10, reward_base: 50 },
        high: { threshold_minutes: 30, penalty_per_minute: 5, reward_base: 20 },
      },
    });
    mockPut.mockResolvedValueOnce({
      data: { threshold_minutes: 45, penalty_per_minute: 6, reward_base: 25 },
    });

    const client = createQueryClient();
    const { result } = renderHook(
      () => ({ query: useSlaConfig(), mutation: useUpdateSlaConfig() }),
      { wrapper: makeWrapper(client) },
    );

    await waitFor(() => expect(result.current.query.isSuccess).toBe(true));

    await act(async () => {
      await result.current.mutation.mutateAsync({
        severity: 'high',
        threshold_minutes: 45,
        penalty_per_minute: 6,
        reward_base: 25,
      });
    });

    const cached = client.getQueryData<any[]>(['sla', 'config']);
    expect(cached?.find((c) => c.severity === 'high')?.threshold_minutes).toBe(45);
    expect(cached?.find((c) => c.severity === 'critical')?.threshold_minutes).toBe(15);
    expect(mockPut).toHaveBeenCalledWith('/sla/config/high', {
      threshold_minutes: 45,
      penalty_per_minute: 6,
      reward_base: 25,
    });
  });

  it('exposes error state and does not mutate cache on failed update', async () => {
    mockGet.mockResolvedValueOnce({
      data: {
        critical: { threshold_minutes: 15, penalty_per_minute: 10, reward_base: 50 },
      },
    });
    mockPut.mockRejectedValueOnce(new Error('save failed'));

    const client = createQueryClient();
    const { result } = renderHook(
      () => ({ query: useSlaConfig(), mutation: useUpdateSlaConfig() }),
      { wrapper: makeWrapper(client) },
    );

    await waitFor(() => expect(result.current.query.isSuccess).toBe(true));

    await act(async () => {
      await expect(
        result.current.mutation.mutateAsync({
          severity: 'critical',
          threshold_minutes: 99,
          penalty_per_minute: 1,
          reward_base: 1,
        }),
      ).rejects.toThrow('save failed');
    });

    const cached = client.getQueryData<any[]>(['sla', 'config']);
    expect(cached?.find((c) => c.severity === 'critical')?.threshold_minutes).toBe(15);
    await waitFor(() => expect(result.current.mutation.isError).toBe(true));
  });
});
