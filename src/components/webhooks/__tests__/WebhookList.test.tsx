import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { WebhookList } from '@/components/webhooks/WebhookList';
import type { Webhook } from '@/types/webhook';

const WEBHOOKS: Webhook[] = [
  {
    id: 'wh-1',
    url: 'https://ops.example.com/hooks/noc',
    events: ['outage.created', 'sla.breached'],
    active: true,
    created_at: '2026-03-01T00:00:00.000Z',
  },
  {
    id: 'wh-2',
    url: 'https://billing.example.com/hooks',
    events: ['payment.processed'],
    active: false,
    created_at: '2026-03-02T00:00:00.000Z',
  },
];

function renderList(
  props: Partial<React.ComponentProps<typeof WebhookList>> = {}
) {
  const handlers = {
    onToggleDeliveries: vi.fn(),
    onEdit: vi.fn(),
    onRotateSecret: vi.fn(),
    onRequestDelete: vi.fn(),
  };
  render(<WebhookList webhooks={WEBHOOKS} {...handlers} {...props} />);
  return handlers;
}

describe('WebhookList', () => {
  it('renders one row per registered endpoint', () => {
    renderList();

    expect(screen.getByTestId('webhook-list')).toBeInTheDocument();
    expect(
      screen.getByText('https://ops.example.com/hooks/noc')
    ).toBeInTheDocument();
    expect(
      screen.getByText('https://billing.example.com/hooks')
    ).toBeInTheDocument();
  });

  it('shows the consistent empty state when no endpoints exist', () => {
    renderList({ webhooks: [], onCreate: vi.fn() });

    const empty = screen.getByTestId('webhook-list-empty');
    expect(empty).toBeInTheDocument();
    expect(
      screen.getByText(/no webhook endpoints registered/i)
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /register first endpoint/i })
    ).toBeInTheDocument();
  });

  it('surfaces the loading skeleton while endpoints are fetched', () => {
    renderList({ isLoading: true });

    expect(screen.getByTestId('webhook-list-loading')).toBeInTheDocument();
    expect(screen.queryByTestId('webhook-list')).not.toBeInTheDocument();
  });

  it('routes row actions to the page handlers', async () => {
    const user = userEvent.setup();
    const handlers = renderList();

    await user.click(screen.getAllByRole('button', { name: /^edit$/i })[0]);
    await user.click(
      screen.getAllByRole('button', { name: /rotate secret/i })[1]
    );
    await user.click(screen.getByTestId('webhook-delete-button-wh-2'));

    expect(handlers.onEdit).toHaveBeenCalledWith(WEBHOOKS[0]);
    expect(handlers.onRotateSecret).toHaveBeenCalledWith(WEBHOOKS[1]);
    expect(handlers.onRequestDelete).toHaveBeenCalledWith(WEBHOOKS[1]);
  });

  it('expands delivery details only for the selected endpoint', () => {
    renderList({
      selectedId: 'wh-1',
      renderDetails: (webhook) => (
        <div data-testid={`details-${webhook.id}`}>deliveries</div>
      ),
    });

    expect(screen.getByTestId('details-wh-1')).toBeInTheDocument();
    expect(screen.queryByTestId('details-wh-2')).not.toBeInTheDocument();
  });
});
