import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

let mockPathname = '/';

vi.mock('next/navigation', () => ({
  usePathname: () => mockPathname,
}));

import Navigation from '@/components/Navigation';
import { ToastProvider } from '@/components/ui/toast';
import { AccessibilityProvider } from '@/providers/accessibility';
import { SessionProvider } from '@/providers/session';

function renderNavigation() {
  return render(
    <AccessibilityProvider>
      <SessionProvider>
        <ToastProvider>
          <Navigation />
        </ToastProvider>
      </SessionProvider>
    </AccessibilityProvider>
  );
}

describe('Navigation active link state and mobile keyboard close', () => {
  beforeEach(() => {
    window.localStorage.clear();
    mockPathname = '/';
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
  });

  it('marks only the active route with aria-current and bold styling', () => {
    mockPathname = '/outages';
    Object.defineProperty(window, 'innerWidth', {
      writable: true,
      configurable: true,
      value: 1440,
    });

    renderNavigation();

    const outagesLink = screen.getByRole('link', { name: 'Outages' });
    const dashboardLink = screen.getByRole('link', { name: 'Dashboard' });
    const paymentsLink = screen.getByRole('link', { name: 'Payments' });

    expect(outagesLink).toHaveAttribute('aria-current', 'page');
    expect(outagesLink).toHaveClass('font-bold');

    expect(dashboardLink).not.toHaveAttribute('aria-current');
    expect(dashboardLink).not.toHaveClass('font-bold');
    expect(paymentsLink).not.toHaveAttribute('aria-current');
    expect(paymentsLink).not.toHaveClass('font-bold');
  });

  it('closes expanded mobile navigation on Escape and returns focus to the toggle', async () => {
    const user = userEvent.setup();
    Object.defineProperty(window, 'innerWidth', {
      writable: true,
      configurable: true,
      value: 640,
    });

    renderNavigation();

    const toggle = screen.getByTestId('nav-collapse-toggle');
    expect(screen.getByTestId('primary-navigation-links')).toHaveAttribute(
      'data-collapsed',
      'true'
    );

    await user.click(toggle);
    expect(screen.getByTestId('primary-navigation-links')).toHaveAttribute(
      'data-collapsed',
      'false'
    );

    await user.keyboard('{Escape}');
    expect(screen.getByTestId('primary-navigation-links')).toHaveAttribute(
      'data-collapsed',
      'true'
    );
    expect(toggle).toHaveFocus();
  });

  it('closes expanded mobile navigation when selecting a link', async () => {
    const user = userEvent.setup();
    Object.defineProperty(window, 'innerWidth', {
      writable: true,
      configurable: true,
      value: 640,
    });

    renderNavigation();

    await user.click(screen.getByTestId('nav-collapse-toggle'));
    expect(screen.getByTestId('primary-navigation-links')).toHaveAttribute(
      'data-collapsed',
      'false'
    );

    await user.click(screen.getByRole('link', { name: 'Outages' }));
    expect(screen.getByTestId('primary-navigation-links')).toHaveAttribute(
      'data-collapsed',
      'true'
    );
  });
});
