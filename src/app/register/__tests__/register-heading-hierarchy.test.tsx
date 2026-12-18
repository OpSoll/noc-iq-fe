import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { expectSequentialHeadings } from '@/test-utils/headings';

vi.mock('@/lib/api', () => ({
  api: { post: vi.fn() },
}));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

import RegisterPage from '@/app/register/page';

describe('RegisterPage — heading hierarchy', () => {
  it('exposes a single primary h1 heading', () => {
    render(<RegisterPage />);
    const headings = screen.getAllByRole('heading', { level: 1 });
    expect(headings).toHaveLength(1);
    expect(headings[0]).toHaveTextContent('Create account');
  });

  it('uses sequential heading levels, including password feedback', () => {
    const { container } = render(<RegisterPage />);
    // Typing renders the strength meter and validation checklist.
    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'abc' },
    });
    fireEvent.change(screen.getByLabelText('Confirm password'), {
      target: { value: 'abd' },
    });
    expectSequentialHeadings(container);
  });

  it('labels the registration form with the page heading', () => {
    render(<RegisterPage />);
    expect(
      screen.getByRole('form', { name: 'Create account' })
    ).toBeInTheDocument();
  });
});
