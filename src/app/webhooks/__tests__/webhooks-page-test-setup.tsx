import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import type { ReactElement } from 'react';
import type { Webhook } from '@/types/webhook';

export const sampleWebhook: Webhook = {
  id: 'wh-1',
  url: 'https://example.com/hook',
  events: ['outage.created'],
  active: true,
  created_at: '2026-01-01T00:00:00Z',
};

/** A promise that never settles, keeping a query in its pending state. */
export function pending<T>(): Promise<T> {
  return new Promise<T>(() => {});
}

export function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { retry: false },
    },
  });
}

export function renderWithQueryClient(ui: ReactElement, client: QueryClient) {
  return render(
    <QueryClientProvider client={client}>{ui}</QueryClientProvider>
  );
}
