import { cleanup, fireEvent, screen } from '@testing-library/react';
import type { QueryClient } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { expectSequentialHeadings } from '@/test-utils/headings';
import {
  createTestQueryClient,
  renderWithQueryClient,
  sampleWebhook,
} from './webhooks-page-test-setup';

vi.mock('@/services/webhookService', () => ({
  fetchWebhooks: vi.fn().mockResolvedValue([]),
  fetchWebhookDeliveries: vi.fn().mockResolvedValue([]),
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

import { fetchWebhooks } from '@/services/webhookService';
import WebhooksPage from '@/app/webhooks/page';

let queryClient: QueryClient;

beforeEach(() => {
  queryClient = createTestQueryClient();
  vi.mocked(fetchWebhooks).mockResolvedValue([sampleWebhook]);
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
  queryClient.clear();
});

describe('WebhooksPage — heading hierarchy', () => {
  it('exposes a single primary h1 heading', async () => {
    renderWithQueryClient(<WebhooksPage />, queryClient);
    await screen.findByText(sampleWebhook.url);

    const h1s = screen.getAllByRole('heading', { level: 1 });
    expect(h1s).toHaveLength(1);
    expect(h1s[0]).toHaveTextContent('Webhooks');
  });

  it('labels the webhook list section with an h2', async () => {
    renderWithQueryClient(<WebhooksPage />, queryClient);
    await screen.findByText(sampleWebhook.url);

    expect(
      screen.getByRole('region', { name: 'Configured webhooks' })
    ).toBeInTheDocument();
  });

  it('keeps heading levels sequential with delivery history expanded', async () => {
    const { container } = renderWithQueryClient(<WebhooksPage />, queryClient);
    fireEvent.click(await screen.findByRole('button', { name: 'Deliveries' }));
    await screen.findByRole('heading', { level: 3, name: 'Delivery history' });

    expectSequentialHeadings(container);
  });

  it('keeps heading levels sequential with the create form open', async () => {
    const { container } = renderWithQueryClient(<WebhooksPage />, queryClient);
    await screen.findByText(sampleWebhook.url);
    fireEvent.click(screen.getByRole('button', { name: '+ New webhook' }));

    expect(
      screen.getByRole('form', { name: 'New webhook' })
    ).toBeInTheDocument();
    expectSequentialHeadings(container);
  });
});
