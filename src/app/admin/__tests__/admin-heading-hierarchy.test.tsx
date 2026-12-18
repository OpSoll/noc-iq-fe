import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { expectSequentialHeadings } from '@/test-utils/headings';

import AdminPage from '@/app/admin/page';

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(() =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            openDisputes: 0,
            errorBudgetRemaining: 100,
            waveStatus: 'Open',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      )
    )
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('AdminPage — heading hierarchy (#1107)', () => {
  it('exposes a single primary h1 heading', async () => {
    render(<AdminPage />);
    const h1s = screen.getAllByRole('heading', { level: 1 });
    expect(h1s).toHaveLength(1);
    expect(h1s[0]).toHaveTextContent('Admin');
    await waitFor(() => {
      expect(screen.queryByText('Loading admin data…')).not.toBeInTheDocument();
    });
  });

  it('uses sequential heading levels (h1 then h2 sections)', async () => {
    const { container } = render(<AdminPage />);
    await waitFor(() => {
      expect(screen.queryByText('Loading admin data…')).not.toBeInTheDocument();
    });
    expectSequentialHeadings(container);
    expect(
      screen.getByRole('heading', { level: 2, name: 'Overview' })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 2, name: 'Tools' })
    ).toBeInTheDocument();
  });

  it('labels overview and tools sections for assistive tech', async () => {
    render(<AdminPage />);
    await waitFor(() => {
      expect(screen.queryByText('Loading admin data…')).not.toBeInTheDocument();
    });
    expect(
      screen.getByRole('region', { name: 'Overview' })
    ).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Tools' })).toBeInTheDocument();
  });
});
