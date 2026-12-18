import { cleanup, fireEvent, screen } from '@testing-library/react';
import type { QueryClient } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createTestQueryClient,
  pending,
  renderWithQueryClient,
  sampleWebhook,
} from './webhooks-page-test-setup';

const mockFetchWebhooks = vi.fn();
const mockFetchDeliveries = vi.fn();

vi.mock('@/services/webhookService', () => ({
  fetchWebhooks: () => mockFetchWebhooks(),
  fetchWebhookDeliveries: (id: string) => mockFetchDeliveries(id),
  createWebhook: vi.fn(),
  updateWebhook: vi.fn(),
  deleteWebhook: vi.fn(),
  retryDelivery: vi.fn(),
  testWebhookConnection: vi.fn(),
  rotateWebhookSecret: vi.fn(),
}));
vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock('@/components/ui/toast', () => ({
  useToast: () => vi.fn(),
}));
vi.mock('@/components/webhooks/WebhookDeliveryChart', () => ({
  WebhookDeliveryChart: () => null,
}));

import WebhooksPage from '@/app/webhooks/page';

let queryClient: QueryClient;

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  queryClient = createTestQueryClient();
  mockFetchWebhooks.mockReset();
  mockFetchDeliveries.mockReset();
  window.localStorage.clear();
});

afterEach(() => {
  // Unmount first so no component is left subscribed to the pending queries,
  // then cancel in-flight requests and drop cached state.
  cleanup();
  queryClient.cancelQueries();
  queryClient.clear();
  vi.clearAllTimers();
  vi.useRealTimers();
});

describe('WebhooksPage — loading state', () => {
  it('shows the list loading indicator while webhooks are pending', () => {
    mockFetchWebhooks.mockReturnValue(pending());
    renderWithQueryClient(<WebhooksPage />, queryClient);

    expect(screen.getByRole('status')).toHaveTextContent('Loading webhooks…');
    expect(
      screen.queryByText('No webhooks configured yet.')
    ).not.toBeInTheDocument();
    expect(mockFetchWebhooks).toHaveBeenCalledTimes(1);
  });

  it('keeps the page heading and create action available while loading', () => {
    mockFetchWebhooks.mockReturnValue(pending());
    renderWithQueryClient(<WebhooksPage />, queryClient);

    expect(
      screen.getByRole('heading', { level: 1, name: 'Webhooks' })
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '+ New webhook' })).toBeEnabled();
  });

  it('shows the delivery history loading indicator while deliveries are pending', async () => {
    mockFetchWebhooks.mockResolvedValue([sampleWebhook]);
    mockFetchDeliveries.mockReturnValue(pending());
    renderWithQueryClient(<WebhooksPage />, queryClient);

    fireEvent.click(await screen.findByRole('button', { name: 'Deliveries' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Loading…');
    expect(mockFetchDeliveries).toHaveBeenCalledWith(sampleWebhook.id);
    expect(
      screen.queryByText('No deliveries match the current filters.')
    ).not.toBeInTheDocument();
  });
});
