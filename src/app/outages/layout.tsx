import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Outages | NOCIQ',
  description: 'Track and manage network outages.',
};

export default function OutagesLayout({ children }: { children: ReactNode }) {
  return children;
}
