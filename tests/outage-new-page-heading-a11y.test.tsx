import { render, screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';

import NewOutagePage from '@/app/outages/new/page';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/services/outages', () => ({ createOutage: vi.fn() }));
vi.mock('@/lib/drafts', async () => {
  const actual =
    await vi.importActual<typeof import('@/lib/drafts')>('@/lib/drafts');
  return {
    ...actual,
    loadDraft: () => null,
    useAutoSaveDraft: vi.fn(),
    clearDraft: vi.fn(),
  };
});
vi.mock('@/hooks/useRaceConditionGuard', () => ({
  useRaceConditionGuard: () => ({
    execute: async (fn: () => unknown) => fn(),
    isPending: false,
  }),
}));

describe('New outage form heading structure', () => {
  it('renders a single primary h1 heading', () => {
    render(<NewOutagePage />);
    const h1s = screen.getAllByRole('heading', { level: 1 });
    expect(h1s).toHaveLength(1);
    expect(h1s[0]).toHaveTextContent('Create Outage');
  });
});
