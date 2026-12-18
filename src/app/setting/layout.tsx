import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Settings | NOCIQ',
  description: 'Manage account session and wallet settings.',
};

export default function SettingsLayout({ children }: { children: ReactNode }) {
  return children;
}
