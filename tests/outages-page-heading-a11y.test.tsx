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
    data: [],
    isLoading: false,
    error: null,
    refetch: vi.fn(),
  }),
}));

describe('Outages page heading structure', () => {
  it('renders a single primary h1 heading', () => {
    render(<OutagesPageClient data={[]} />);
    const h1s = screen.getAllByRole('heading', { level: 1 });
    expect(h1s).toHaveLength(1);
    expect(h1s[0]).toHaveTextContent('Outages');
  });
});
