import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { expectSequentialHeadings } from '@/test-utils/headings';

vi.mock('@/lib/api', () => ({
  api: { post: vi.fn() },
}));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

import LoginPage from '@/app/login/page';

describe('LoginPage — heading hierarchy', () => {
  it('exposes a single primary h1 heading', () => {
    render(<LoginPage />);
    const headings = screen.getAllByRole('heading', { level: 1 });
    expect(headings).toHaveLength(1);
    expect(headings[0]).toHaveTextContent('Sign in');
  });

  it('uses sequential heading levels', () => {
    const { container } = render(<LoginPage />);
    expectSequentialHeadings(container);
  });

  it('labels the sign-in form with the page heading', () => {
    render(<LoginPage />);
    expect(screen.getByRole('form', { name: 'Sign in' })).toBeInTheDocument();
  });
});
