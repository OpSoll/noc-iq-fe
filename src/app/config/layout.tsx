import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'SLA Configuration | NOCIQ',
  description: 'Configure SLA thresholds and payout rules.',
};

export default function ConfigLayout({ children }: { children: ReactNode }) {
  return children;
}
