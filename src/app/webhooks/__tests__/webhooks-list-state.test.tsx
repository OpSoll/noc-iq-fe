import { cleanup, screen } from '@testing-library/react';
import type { QueryClient } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createTestQueryClient,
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
  queryClient = createTestQueryClient();
  mockFetchWebhooks.mockReset();
  mockFetchDeliveries.mockReset();
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
  queryClient.cancelQueries();
  queryClient.clear();
});

describe('Webhook list states', () => {
  it('renders configured webhook details by default', async () => {
    mockFetchWebhooks.mockResolvedValue([sampleWebhook]);

    renderWithQueryClient(<WebhooksPage />, queryClient);

    expect(
      await screen.findByText('https://example.com/hook')
    ).toBeInTheDocument();
    expect(screen.getByText(/outage\.created/)).toBeInTheDocument();
    expect(screen.getByText('Active')).toBeInTheDocument();
  });

  it('shows the empty state when no webhooks are configured', async () => {
    mockFetchWebhooks.mockResolvedValue([]);

    renderWithQueryClient(<WebhooksPage />, queryClient);

    expect(
      await screen.findByText('No webhooks configured yet.')
    ).toBeInTheDocument();
    expect(
      screen.queryByText('https://example.com/hook')
    ).not.toBeInTheDocument();
  });
});
