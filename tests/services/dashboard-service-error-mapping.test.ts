/**
 * API error-mapping tests for dashboard service.
 * Closes #1141
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import axios from 'axios';

vi.mock('@/lib/api', () => ({
  api: {
    get: vi.fn(),
  },
}));

import { api } from '@/lib/api';
import { fetchDashboardMetrics } from '@/services/dashboardService';

const mockGet = vi.mocked(api.get);

function makeAxiosError(status: number, message: string) {
  const err = new axios.AxiosError(message);
  err.isAxiosError = true;
  err.response = {
    status,
    data: { message },
    statusText: '',
    headers: {},
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    config: {} as any,
  };
  return err;
}

const kpiPayload = {
  total_outages: 100,
  total_violations: 20,
  total_rewards: 500,
  total_penalties: 200,
  net_payout: 300,
};

const trendPayload = [
  {
    date: '2024-01-01',
    total_outages: 10,
    violations: 2,
    rewards: 50,
    penalties: 20,
  },
  {
    date: '2024-01-02',
    total_outages: 0,
    violations: 0,
    rewards: 0,
    penalties: 0,
  },
];

beforeEach(() => {
  vi.clearAllMocks();
});

// ---------------------------------------------------------------------------
// Success response mapping
// ---------------------------------------------------------------------------

describe('fetchDashboardMetrics — success response mapping', () => {
  it('computes sla_compliance_percentage correctly', async () => {
    mockGet
      .mockResolvedValueOnce({ data: kpiPayload })
      .mockResolvedValueOnce({ data: trendPayload });

    const result = await fetchDashboardMetrics();

    // 80 compliant out of 100 total = 80%
    expect(result.sla_compliance_percentage).toBeCloseTo(80, 1);
  });

  it('maps penalties and rewards totals and counts', async () => {
    mockGet
      .mockResolvedValueOnce({ data: kpiPayload })
      .mockResolvedValueOnce({ data: trendPayload });

    const result = await fetchDashboardMetrics();

    expect(result.penalties.total).toBe(200);
    expect(result.penalties.count).toBe(20);
    expect(result.rewards.total).toBe(500);
    expect(result.rewards.count).toBe(80); // compliantOutages = 100 - 20
  });

  it('maps trend points with compliance_percentage', async () => {
    mockGet
      .mockResolvedValueOnce({ data: kpiPayload })
      .mockResolvedValueOnce({ data: trendPayload });

    const result = await fetchDashboardMetrics();

    expect(result.trends).toHaveLength(2);
    // Day 1: (10 - 2) / 10 * 100 = 80%
    expect(result.trends[0].compliance_percentage).toBeCloseTo(80, 1);
    expect(result.trends[0].period).toBe('2024-01-01');
    expect(result.trends[0].penalties).toBe(20);
    expect(result.trends[0].rewards).toBe(50);
  });

  it('returns 0% compliance when total_outages is 0', async () => {
    mockGet
      .mockResolvedValueOnce({
        data: { ...kpiPayload, total_outages: 0, total_violations: 0 },
      })
      .mockResolvedValueOnce({ data: [] });

    const result = await fetchDashboardMetrics();

    expect(result.sla_compliance_percentage).toBe(0);
    expect(result.trends).toEqual([]);
  });

  it('returns 0% compliance for a trend point with 0 total_outages', async () => {
    mockGet.mockResolvedValueOnce({ data: kpiPayload }).mockResolvedValueOnce({
      data: [
        {
          date: '2024-01-02',
          total_outages: 0,
          violations: 0,
          rewards: 0,
          penalties: 0,
        },
      ],
    });

    const result = await fetchDashboardMetrics();

    expect(result.trends[0].compliance_percentage).toBe(0);
  });

  it('passes filters as query params', async () => {
    mockGet
      .mockResolvedValueOnce({ data: kpiPayload })
      .mockResolvedValueOnce({ data: trendPayload });

    await fetchDashboardMetrics({
      date_from: '2024-01-01',
      date_to: '2024-01-31',
      severity: 'high',
    });

    expect(mockGet).toHaveBeenCalledWith(
      '/sla/analytics/dashboard',
      expect.objectContaining({
        params: expect.objectContaining({
          date_from: '2024-01-01',
          date_to: '2024-01-31',
          severity: 'high',
        }),
      })
    );
  });

  it('strips undefined/empty filter values from params', async () => {
    mockGet
      .mockResolvedValueOnce({ data: kpiPayload })
      .mockResolvedValueOnce({ data: trendPayload });

    await fetchDashboardMetrics({ date_from: '', severity: undefined });

    // Empty string and undefined should be filtered out
    const callParams = mockGet.mock.calls[0][1] as {
      params: Record<string, unknown>;
    };
    expect(callParams.params).not.toHaveProperty('date_from');
    expect(callParams.params).not.toHaveProperty('severity');
  });

  it('clamps compliantOutages to 0 when violations exceed total_outages', async () => {
    mockGet
      .mockResolvedValueOnce({
        data: { ...kpiPayload, total_outages: 5, total_violations: 10 },
      })
      .mockResolvedValueOnce({ data: [] });

    const result = await fetchDashboardMetrics();

    // compliantOutages = max(0, 5 - 10) = 0
    expect(result.rewards.count).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// API error mapping
// ---------------------------------------------------------------------------

describe('fetchDashboardMetrics — API error mapping', () => {
  it('throws when the KPI endpoint returns a 500', async () => {
    mockGet
      .mockRejectedValueOnce(makeAxiosError(500, 'Internal server error'))
      .mockResolvedValueOnce({ data: trendPayload });

    await expect(fetchDashboardMetrics()).rejects.toThrow();
  });

  it('throws when the trends endpoint returns a 503', async () => {
    mockGet
      .mockResolvedValueOnce({ data: kpiPayload })
      .mockRejectedValueOnce(makeAxiosError(503, 'Service unavailable'));

    await expect(fetchDashboardMetrics()).rejects.toThrow();
  });

  it('throws when the KPI endpoint returns a 401', async () => {
    mockGet
      .mockRejectedValueOnce(makeAxiosError(401, 'Unauthorized'))
      .mockResolvedValueOnce({ data: trendPayload });

    await expect(fetchDashboardMetrics()).rejects.toThrow();
  });

  it('throws when the KPI endpoint returns a 403', async () => {
    mockGet
      .mockRejectedValueOnce(makeAxiosError(403, 'Forbidden'))
      .mockResolvedValueOnce({ data: trendPayload });

    await expect(fetchDashboardMetrics()).rejects.toThrow();
  });
});

// ---------------------------------------------------------------------------
// Non-Axios error fallback
// ---------------------------------------------------------------------------

describe('fetchDashboardMetrics — non-Axios error fallback', () => {
  it('propagates plain Error messages', async () => {
    mockGet.mockRejectedValueOnce(new Error('Network gone'));
    await expect(fetchDashboardMetrics()).rejects.toThrow('Network gone');
  });

  it('propagates timeout errors', async () => {
    mockGet.mockRejectedValueOnce(new Error('timeout of 15000ms exceeded'));
    await expect(fetchDashboardMetrics()).rejects.toThrow(
      'timeout of 15000ms exceeded'
    );
  });
});
