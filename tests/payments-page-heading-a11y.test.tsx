import { render, screen } from '@testing-library/react';
import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';

import PaymentPage from '@/app/payments/page';

vi.mock('@/hooks/useUrlSync', () => ({
  useUrlSync: (defaults: Record<string, string>) =>
    [defaults, vi.fn()] as const,
}));
vi.mock('@/lib/explorer', () => ({
  explorerLink: () => null,
  STELLAR_NETWORK_LABEL: 'Testnet',
}));
vi.mock('@/services/paymentService', () => ({
  PaymentService: {
    fetchPayments: async () => ({
      items: [],
      total: 0,
      page: 1,
      page_size: 20,
    }),
  },
}));

describe('Payments page heading structure', () => {
  it('renders a single primary h1 heading', async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={client}>
        <PaymentPage />
      </QueryClientProvider>
    );
    const h1s = await screen.findAllByRole('heading', { level: 1 });
    expect(h1s).toHaveLength(1);
    expect(h1s[0]).toHaveTextContent('Payments');
  });
});
