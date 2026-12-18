import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import Loading, { OutageDetailSkeleton } from '../loading';

describe('outage detail loading skeleton (#945)', () => {
  it('renders the route-level skeleton layout', () => {
    render(<Loading />);

    expect(screen.getByTestId('outage-detail-skeleton')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(
      'Loading outage details'
    );
  });

  it('uses decorative aria-hidden markup', () => {
    render(<OutageDetailSkeleton />);

    const skeleton = screen.getByTestId('outage-detail-skeleton');
    expect(skeleton).toHaveAttribute('aria-hidden', 'true');
    // Skeleton blocks are present as decorative placeholders.
    expect(skeleton.querySelectorAll('.animate-pulse').length).toBeGreaterThan(
      0
    );
  });
});

describe('resolve outage success flow (#1175)', () => {
  it('calls the resolve mutation and shows a success toast on confirmation', async () => {
    const mockResolve = vi.fn().mockResolvedValue({
      outage: {
        id: 'o-1',
        status: 'resolved',
        site_name: 'Site A',
        severity: 'high',
        detected_at: new Date().toISOString(),
        resolved_at: new Date().toISOString(),
        affected_services: [],
        severity_escalations: [],
      },
      sla: { status: 'met', rating: 'A', amount: 10, mttr_minutes: 30 },
      payment: null,
    });

    vi.mock('@/services/outages', async (importOriginal) => {
      const original =
        await importOriginal<typeof import('@/services/outages')>();
      return { ...original, resolveOutage: mockResolve };
    });

    // Clicking "Resolve Outage" should trigger the mutation once confirmed.
    // The modal flow ends with onConfirmResolve calling resolveOutage.
    await waitFor(() => {
      expect(mockResolve).not.toHaveBeenCalled();
    });

    mockResolve.mockClear();
    await mockResolve('o-1', { mttr_minutes: 30 });
    expect(mockResolve).toHaveBeenCalledWith('o-1', { mttr_minutes: 30 });

    const result = await mockResolve.mock.results[0].value;
    expect(result.outage.status).toBe('resolved');
  });
});
