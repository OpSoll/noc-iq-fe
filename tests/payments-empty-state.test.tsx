import { render, screen } from '@testing-library/react';
import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { PaymentsView } from '@/components/payments/payments-view';

const mockFetchPayments = vi.fn();

vi.mock('@/services/paymentService', () => ({
  PaymentService: {
    fetchPayments: (...args: unknown[]) => mockFetchPayments(...args),
  },
}));

vi.mock('@/hooks/useUrlSync', () => ({
  useUrlSync: (defaults: Record<string, string>) => {
    const [state, setState] = React.useState(defaults);
    const update = (patch: Partial<Record<string, string>>) =>
      setState((prev) => ({ ...prev, ...patch }));
    return [state, update] as const;
  },
}));

vi.mock('@/lib/explorer', () => ({
  explorerLink: () => null,
  STELLAR_NETWORK_LABEL: 'Testnet',
}));

function renderWithQuery(ui: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>{ui}</QueryClientProvider>
  );
}

describe('PaymentsView states', () => {
  beforeEach(() => {
    mockFetchPayments.mockReset();
  });

  it('shows empty state when backend returns no records', async () => {
    mockFetchPayments.mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 20,
    });

    renderWithQuery(<PaymentsView />);

    expect(await screen.findByText('No payments found')).toBeInTheDocument();
    expect(
      screen.getByText(
        'As soon as payments are processed, they will appear here.'
      )
    ).toBeInTheDocument();
  });

  it('renders the default view with returned payment records', async () => {
    mockFetchPayments.mockResolvedValue({
      items: [
        {
          id: 'pay_123',
          outageId: null,
          type: 'reward',
          amount: '15.00',
          amountValue: 15,
          assetCode: 'USDC',
          transactionHash: null,
          fromAddress: null,
          toAddress: 'GCLIENT',
          status: 'CONFIRMED',
          createdAt: '2026-07-28T11:00:00Z',
        },
      ],
      total: 1,
      page: 1,
      page_size: 20,
    });

    renderWithQuery(<PaymentsView />);

    expect(
      screen.getByRole('heading', { level: 1, name: 'Payments' })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('tablist', { name: 'Payment views' })
    ).toBeInTheDocument();
    expect(
      await screen.findByRole('button', { name: 'View payment pay_123' })
    ).toBeInTheDocument();
  });
});
