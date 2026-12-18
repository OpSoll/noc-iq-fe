import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';

import NewOutagePage from '@/app/outages/new/page';

const mockCreate = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/services/outages', () => ({
  createOutage: (...args: unknown[]) => mockCreate(...args),
}));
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

describe('New outage form loading state', () => {
  it('shows pending loading state while create request is in flight', async () => {
    mockCreate.mockImplementation(() => new Promise(() => {}));
    render(<NewOutagePage />);

    fireEvent.change(screen.getByPlaceholderText('e.g. Lagos Node 1'), {
      target: { value: 'Site A' },
    });
    fireEvent.change(screen.getByPlaceholderText('Describe the outage…'), {
      target: { value: 'Down' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create Outage' }));

    expect(
      await screen.findByRole('button', { name: 'Creating…' })
    ).toBeDisabled();
  });
});
