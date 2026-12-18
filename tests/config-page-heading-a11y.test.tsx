import { render, screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';

import SlaConfigPage from '@/app/config/page';

vi.mock('@/lib/api', () => ({
  api: { get: vi.fn().mockResolvedValue({ data: {} }), put: vi.fn() },
}));

describe('SLA config page heading structure', () => {
  it('renders a single primary h1 heading', async () => {
    render(<SlaConfigPage />);
    const h1s = await screen.findAllByRole('heading', { level: 1 });
    expect(h1s).toHaveLength(1);
    expect(h1s[0]).toHaveTextContent('SLA Configuration Management');
  });
});
