import { render, screen } from '@testing-library/react';
import type { ColumnDef } from '@tanstack/react-table';
import { describe, expect, it } from 'vitest';

import { DataTable } from './data-table';

interface Row {
  name: string;
  status: string;
}

const columns: ColumnDef<Row, unknown>[] = [
  { accessorKey: 'name', header: 'Name' },
  { accessorKey: 'status', header: 'Status' },
];

describe('DataTable', () => {
  it('renders column headers and row data by default', () => {
    render(
      <DataTable
        columns={columns}
        data={[{ name: 'API', status: 'Healthy' }]}
      />
    );

    expect(
      screen.getByRole('columnheader', { name: 'Name' })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('columnheader', { name: 'Status' })
    ).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: 'API' })).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: 'Healthy' })).toBeInTheDocument();
  });

  it('renders the empty state when there are no rows', () => {
    render(
      <DataTable columns={columns} data={[]} emptyMessage="No services found" />
    );

    expect(screen.getByText('No services found')).toBeInTheDocument();
  });
});
