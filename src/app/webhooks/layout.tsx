import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Webhooks | NOCIQ',
  description: 'Configure webhook endpoints and inspect deliveries.',
};

export default function WebhooksLayout({ children }: { children: ReactNode }) {
  return children;
}
