import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';

import OutagesPageClient from '@/app/outages/components/outages-page-client';

const mockRefetch = vi.fn();
vi.mock('@tanstack/react-query', () => ({
  useQuery: () => ({
    data: undefined,
    isLoading: false,
    error: new Error('Boom'),
    refetch: mockRefetch,
  }),
}));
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

describe('Outages list retry', () => {
  it('shows retry action on error and triggers refetch', async () => {
    render(<OutagesPageClient />);
    expect(screen.getByText('Boom')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(mockRefetch).toHaveBeenCalled();
  });
});
