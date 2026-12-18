import { render, screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';

import OutagesPageClient from '@/app/outages/components/outages-page-client';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/hooks/useSession', () => ({ useSession: () => ({ user: null }) }));
vi.mock('@/hooks/useUrlSync', () => ({
  useUrlSync: (defaults: Record<string, string>) =>
    [defaults, vi.fn()] as const,
}));
vi.mock('@/hooks/useAutoRefresh', () => ({
  useAutoRefresh: () => ({ refetchInterval: false, isPolling: false }),
}));
vi.mock('@/components/ui/toast', () => ({ useToast: () => vi.fn() }));
vi.mock('@/services/outages', () => ({
  deleteOutage: vi.fn(),
  getOutages: vi.fn(),
  resolveOutage: vi.fn(),
}));
vi.mock('@tanstack/react-query', () => ({
  useQuery: () => ({
    data: undefined,
    isLoading: true,
    error: null,
    refetch: vi.fn(),
  }),
}));

describe('Outages list loading state', () => {
  it('renders loading status while outages are pending', () => {
    render(<OutagesPageClient />);
    const loadingStatus = screen
      .getAllByRole('status')
      .find((el) => /Loading outages/.test(el.textContent ?? ''));
    expect(loadingStatus).toBeDefined();
    expect(loadingStatus).toHaveTextContent('Loading outages…');
  });
});
