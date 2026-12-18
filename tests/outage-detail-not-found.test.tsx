import { render, screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';

import OutageDetailsPage from '@/app/outages/[id]/page';

vi.mock('next/navigation', () => ({
  useParams: () => ({ id: 'missing-id' }),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
}));

vi.mock('@/hooks/useOutageRealtime', () => ({ announce: vi.fn() }));
vi.mock('@/hooks/useSession', () => ({ useSession: () => ({ user: null }) }));
vi.mock('@/components/ui/toast', () => ({ useToast: () => vi.fn() }));
vi.mock('@/components/outages/SLADisputesPanel', () => ({
  SLADisputesPanel: () => null,
}));
vi.mock('@/components/outages/PostMortemUploader', () => ({
  PostMortemUploader: () => null,
}));
vi.mock('@/components/outages/OutageDurationCounter', () => ({
  OutageDurationCounter: () => null,
}));
vi.mock('@/features/outages/components/ResolveOutageModal', () => ({
  ResolveOutageModal: () => null,
}));

const mockGetOutage = vi.fn();
vi.mock('@/services/outages', () => ({
  getOutage: (...args: unknown[]) => mockGetOutage(...args),
  resolveOutage: vi.fn(),
  updateOutage: vi.fn(),
  deleteOutage: vi.fn(),
  escalateOutage: vi.fn(),
}));

describe('Outage detail not-found state', () => {
  it('shows not-found UI and back link when outage is missing', async () => {
    mockGetOutage.mockResolvedValueOnce(null);
    render(<OutageDetailsPage />);
    expect(await screen.findByText('Outage not found')).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /back to list/i })
    ).toBeInTheDocument();
  });
});
