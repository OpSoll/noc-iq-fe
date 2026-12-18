import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import {
  AuditLogViewer,
  HealthMetricsPanel,
} from '@/components/admin/AuditLogAndHealthPanels';
import { DisputesDrawer } from '@/components/admin/DisputesDrawer';
import ErrorBudgetPage from '@/app/admin/error-budget/page';
import Wave5DashboardPage from '@/app/admin/wave5/page';

describe('Admin empty states and tables', () => {
  it('renders helpful empty state for AuditLogViewer when entries are empty', () => {
    render(<AuditLogViewer entries={[]} isAuthorized />);
    expect(screen.getByText('No audit log entries found.')).toBeInTheDocument();
  });

  it('renders fallback message for HealthMetricsPanel when snapshot is null', () => {
    render(<HealthMetricsPanel snapshot={null} />);
    expect(screen.getByText('Health data unavailable.')).toBeInTheDocument();
  });

  it('renders empty state for DisputesDrawer when disputes list is empty', () => {
    render(<DisputesDrawer isOpen onClose={vi.fn()} disputes={[]} />);
    expect(screen.getByText(/no disputes/i)).toBeInTheDocument();
  });

  it('renders admin dashboard pages without runtime errors', () => {
    render(<Wave5DashboardPage />);
    expect(screen.getByText('Wave 5 Closure Dashboard')).toBeInTheDocument();

    render(<ErrorBudgetPage />);
    expect(screen.getByText('Error Budget Dashboard')).toBeInTheDocument();
  });
});
