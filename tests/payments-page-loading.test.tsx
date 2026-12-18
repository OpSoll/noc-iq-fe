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
  PaymentService: { fetchPayments: () => new Promise(() => {}) },
}));

describe('Payments page loading state', () => {
  it('renders loading skeleton rows while payments are pending', () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const { container } = render(
      <QueryClientProvider client={client}>
        <PaymentPage />
      </QueryClientProvider>
    );
    expect(
      screen.getByRole('heading', { level: 1, name: 'Payments' })
    ).toBeInTheDocument();
    expect(container.querySelectorAll('.animate-pulse').length).toBeGreaterThan(
      0
    );
  });
});
