import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import DeliveryHistoryDrawer from '@/components/webhooks/DeliveryHistoryDrawer';

describe('DeliveryHistoryDrawer empty state', () => {
  it('renders an empty-state message without crashing when deliveries are empty', () => {
    render(
      <DeliveryHistoryDrawer
        isOpen
        deliveries={[]}
        webhookUrl="https://example.com/hooks/empty"
        onClose={vi.fn()}
      />
    );

    expect(
      screen.getByText('No dispatches recorded for this endpoint yet.')
    ).toBeInTheDocument();
    expect(screen.queryAllByTestId('delivery-log-row')).toHaveLength(0);
    expect(screen.getByTestId('delivery-log-list')).toBeEmptyDOMElement();
  });
});
