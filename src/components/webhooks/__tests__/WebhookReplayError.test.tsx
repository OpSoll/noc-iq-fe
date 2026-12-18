import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import DeliveryHistoryDrawer from '@/components/webhooks/DeliveryHistoryDrawer';
import DeadLetterTable from '@/components/webhooks/DeadLetterTable';
import type { WebhookDelivery } from '@/types/webhook';

const FAILED_DELIVERY: WebhookDelivery = {
  id: 'fail-1',
  webhook_id: 'w1',
  event: 'sla.breached',
  status: 'failed',
  response_code: 500,
  created_at: '2026-01-15T11:00:00.000Z',
  request_body: { sla_id: 3 },
  response_body: 'upstream error',
  latency_ms: 500,
  attempts: 5,
} as WebhookDelivery;

describe('Webhook replay error handling', () => {
  it('displays error feedback when DeliveryHistoryDrawer resend fails', async () => {
    const user = userEvent.setup();
    const onResend = vi
      .fn()
      .mockRejectedValue(new Error('Network timeout during replay'));

    render(
      <DeliveryHistoryDrawer
        isOpen
        deliveries={[FAILED_DELIVERY]}
        webhookUrl="https://example.com/hooks/noc"
        onClose={vi.fn()}
        onResend={onResend}
      />
    );

    await user.click(screen.getByTestId('delivery-log-toggle'));
    await user.click(screen.getByTestId('delivery-resend-button'));

    await waitFor(() => {
      expect(screen.getByTestId('delivery-resend-error')).toHaveTextContent(
        'Network timeout during replay'
      );
    });
  });

  it('displays error status when DeadLetterTable batch replay fails', async () => {
    const user = userEvent.setup();
    const onReplayBatch = vi
      .fn()
      .mockRejectedValue(new Error('Downstream 503'));

    render(
      <DeadLetterTable
        deliveries={[FAILED_DELIVERY]}
        webhookUrl="https://example.com/hooks/noc"
        onReplayBatch={onReplayBatch}
      />
    );

    await user.click(screen.getByTestId('dead-letter-select'));
    await user.click(screen.getByTestId('dead-letter-replay'));

    const status = await screen.findByTestId('dead-letter-replay-status');
    expect(status).toHaveAttribute('aria-live', 'polite');
    expect(status).toBeInTheDocument();
  });
});
