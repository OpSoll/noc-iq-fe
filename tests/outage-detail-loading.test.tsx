import { render, screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';

import OutageDetailsPage from '@/app/outages/[id]/page';

vi.mock('next/navigation', () => ({
  useParams: () => ({ id: 'outage-1' }),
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

vi.mock('@/services/outages', () => ({
  getOutage: () => new Promise(() => {}),
  resolveOutage: vi.fn(),
  updateOutage: vi.fn(),
  deleteOutage: vi.fn(),
  escalateOutage: vi.fn(),
}));

describe('Outage detail loading state', () => {
  it('shows loading UI while outage detail is pending', () => {
    render(<OutageDetailsPage />);
    expect(screen.getByText('Loading outage details')).toBeInTheDocument();
  });
});
