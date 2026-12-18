import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Payments | NOCIQ',
  description: 'Review settlement and payout activity.',
};

export default function PaymentsLayout({ children }: { children: ReactNode }) {
  return children;
}
