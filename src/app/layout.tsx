import { headers } from 'next/headers';
import { ReactNode } from 'react';
import { Inter, Roboto_Mono } from 'next/font/google';

import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
});

const robotoMono = Roboto_Mono({
  subsets: ['latin'],
  variable: '--font-roboto-mono',
});

import Navigation from '@/components/Navigation';
import RouteGuard from '@/components/RouteGuard';
import ClientShell from '@/components/ClientShell';
import SkipNav from '@/components/SkipNav';
import { ToastProvider } from '@/components/ui/toast';
import { ReactQueryProvider } from '@/providers/react-query';
import { SessionProvider } from '@/providers/session';
import { AccessibilityProvider } from '@/providers/accessibility';
import { FeatureFlagProvider } from '@/providers/feature-flags';
import { NetworkStatusProvider } from '@/contexts/NetworkStatusContext';
import { OfflineBanner } from '@/components/OfflineBanner';
import { LiveRegion } from '@/hooks/useOutageRealtime';

export const metadata = {
  title: 'NOCIQ',
  description: 'Base app shell',
};

interface RootLayoutProps {
  children: ReactNode;
}

export default async function RootLayout({ children }: RootLayoutProps) {
  const requestHeaders = await headers();
  const nonce = requestHeaders.get('x-nonce') ?? undefined;

  return (
    <html lang="en" className={`${inter.variable} ${robotoMono.variable}`}>
      <head>
        {/* Perf #560: DNS prefetch + preconnect to cut Time-to-First-Byte latency
            for external Stellar network endpoints used by RPC / Horizon calls. */}
        <link rel="dns-prefetch" href="https://horizon-testnet.stellar.org" />
        <link rel="dns-prefetch" href="https://soroban-testnet.stellar.org" />
        <link
          rel="preconnect"
          href="https://horizon-testnet.stellar.org"
          crossOrigin="anonymous"
        />
        <link
          rel="preconnect"
          href="https://soroban-testnet.stellar.org"
          crossOrigin="anonymous"
        />
      </head>
      <body>
        {/* A11y #537: single sr-only aria-live="polite" region for the whole
            app, so dynamic status changes (e.g. outage resolution) are
            announced to screen reader users without moving focus. */}
        <LiveRegion />
        {/* A11y #679: announces the page title on a client-side route change.
            Separate from LiveRegion because that region is for transient
            status, while this one reports where the user has navigated to. */}
        <div
          id="route-announcer"
          role="status"
          aria-live="polite"
          className="sr-only"
        />
        <ReactQueryProvider>
          <SessionProvider>
            <FeatureFlagProvider>
              <ToastProvider>
                <AccessibilityProvider>
                  <RouteGuard>
                    <NetworkStatusProvider>
                      <OfflineBanner />
                      {/* Skip-to-main link — first focusable element on every page (closes #702) */}
                      <SkipNav />
                      <Navigation />
                      <ClientShell nonce={nonce}>{children}</ClientShell>
                    </NetworkStatusProvider>
                  </RouteGuard>
                </AccessibilityProvider>
              </ToastProvider>
            </FeatureFlagProvider>
          </SessionProvider>
        </ReactQueryProvider>
      </body>
    </html>
  );
}
