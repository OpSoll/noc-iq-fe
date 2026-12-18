import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import SlaConfigPage from '@/app/config/page';

const mockGet = vi.fn();
const mockPut = vi.fn();

vi.mock('@/lib/api', () => ({
  api: {
    get: (...args: unknown[]) => mockGet(...args),
    put: (...args: unknown[]) => mockPut(...args),
  },
}));

describe('SLA config save failure', () => {
  beforeEach(() => {
    mockGet.mockReset();
    mockPut.mockReset();
  });

  it('shows error feedback and keeps form editable when save fails', async () => {
    mockGet.mockResolvedValue({
      data: {
        critical: {
          threshold_minutes: 30,
          penalty_per_minute: 10,
          reward_base: 150,
        },
      },
    });
    mockPut.mockRejectedValue(new Error('Save failed'));

    render(<SlaConfigPage />);

    expect(
      await screen.findByText('Severity Service Level Agreements')
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    const thresholdInput = screen.getByLabelText('Threshold (minutes)');
    fireEvent.change(thresholdInput, { target: { value: '45' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));

    expect(await screen.findByText('Save failed')).toBeInTheDocument();
    expect(screen.getByLabelText('Threshold (minutes)')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save Changes' })).toBeEnabled();

    await waitFor(() => expect(mockPut).toHaveBeenCalled());
  });
});
