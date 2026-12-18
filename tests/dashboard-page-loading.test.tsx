import { render, screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';

import Dashboard from '@/app/page';

vi.mock('@/hooks/useUrlSync', () => ({
  useUrlSync: (defaults: Record<string, string>) =>
    [defaults, vi.fn()] as const,
}));
vi.mock('@/hooks/useAutoRefresh', () => ({
  useAutoRefresh: () => ({
    refetchInterval: false,
    intervalMs: 0,
    setIntervalMs: vi.fn(),
    isTabVisible: true,
  }),
}));
vi.mock('@/components/ui/toast', () => ({ useToast: () => vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/services/dashboardService', () => ({
  fetchDashboardMetrics: vi.fn(),
}));
vi.mock('@/services/outages', () => ({ getOutages: vi.fn() }));
vi.mock('@tanstack/react-query', () => ({
  useQuery: () => ({
    isLoading: true,
    isError: false,
    data: undefined,
    dataUpdatedAt: 0,
    isFetching: false,
    refetch: vi.fn(),
  }),
}));

describe('Dashboard loading state', () => {
  it('renders loading skeleton/status for dashboard', () => {
    render(<Dashboard />);
    expect(screen.getByText('Loading SLA metrics')).toBeInTheDocument();
  });
});
