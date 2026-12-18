import { render, screen } from '@testing-library/react';
import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';

import SettingsPage from '@/app/setting/page';

vi.mock('@/lib/api', () => ({
  api: { get: vi.fn(), post: vi.fn() },
  getAccessToken: () => null,
  clearTokens: vi.fn(),
  setTokens: vi.fn(),
}));
vi.mock('@/lib/explorer', () => ({
  explorerLink: () => null,
  STELLAR_NETWORK_LABEL: 'Testnet',
}));
vi.mock('@/hooks/useSession', () => ({
  useSession: () => ({ state: 'unauthenticated', user: null, logout: vi.fn() }),
}));
vi.mock('@/components/ui/toast', () => ({
  useToast: () => vi.fn(),
  ToastProvider: ({ children }: { children: React.ReactNode }) => (
    <>{children}</>
  ),
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: vi.fn() }) }));

describe('Settings page heading structure', () => {
  it('renders a single primary h1 heading', () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={client}>
        <SettingsPage />
      </QueryClientProvider>
    );
    const h1s = screen.getAllByRole('heading', { level: 1 });
    expect(h1s).toHaveLength(1);
    expect(h1s[0]).toHaveTextContent('Settings and Wallet Control');
  });
});
