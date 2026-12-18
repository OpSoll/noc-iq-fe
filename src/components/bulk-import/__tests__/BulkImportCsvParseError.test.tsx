import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

import BulkImportView from '@/components/bulk-import/bulk-import-view';

describe('BulkImportView CSV parse error path', () => {
  it('shows visible validation errors for malformed CSV and keeps valid CSV working', async () => {
    const user = userEvent.setup();
    render(<BulkImportView />);

    const input = screen.getByLabelText('Choose file') as HTMLInputElement;

    const malformedCsv = new File(
      ['service_id,start_time,end_time\nonly-one-column'],
      'malformed.csv',
      { type: 'text/csv' }
    );

    await user.upload(input, malformedCsv);

    await waitFor(() => {
      expect(screen.getByText(/validation error/i)).toBeInTheDocument();
      expect(screen.getByText(/Column count mismatch/i)).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: 'Upload File' })).toBeDisabled();

    const validCsv = new File(
      [
        'service_id,start_time,end_time\nsvc-1,2026-01-10T10:00:00Z,2026-01-10T11:00:00Z',
      ],
      'valid.csv',
      { type: 'text/csv' }
    );

    await user.upload(input, validCsv);

    await waitFor(() => {
      expect(
        screen.queryByText(/Column count mismatch/i)
      ).not.toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: 'Upload File' })).toBeEnabled();
  });
});
