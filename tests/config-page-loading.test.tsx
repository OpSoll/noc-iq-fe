import { render, screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';

import SlaConfigPage from '@/app/config/page';

vi.mock('@/lib/api', () => ({
  api: { get: () => new Promise(() => {}), put: vi.fn() },
}));
vi.mock('@/components/ui/toast', () => ({ useToast: () => vi.fn() }));

describe('SLA config loading state', () => {
  it('shows loading state while config is pending', () => {
    render(<SlaConfigPage />);
    expect(screen.getByText('Loading SLA configuration')).toBeInTheDocument();
  });
});
