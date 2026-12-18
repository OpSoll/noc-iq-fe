import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';

const pushMock = vi.fn();
let searchParams = new URLSearchParams();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: pushMock }),
  useSearchParams: () => searchParams,
}));

import { useOutagesTableState } from '@/hooks/useOutagesTableState';

describe('useOutagesTableState', () => {
  beforeEach(() => {
    pushMock.mockReset();
    searchParams = new URLSearchParams();
  });

  it('returns defaults when URL params are absent/invalid', () => {
    searchParams = new URLSearchParams('page=0&page_size=10&sort_field=nope&sort_order=sideways');
    const { result } = renderHook(() => useOutagesTableState());

    expect(result.current.state).toMatchObject({
      page: 1,
      page_size: 10,
      severity: undefined,
      status: undefined,
      search: undefined,
      sort_field: undefined,
      sort_order: 'desc',
    });
  });

  it('updates filters/search and resets page to 1', () => {
    searchParams = new URLSearchParams('page=4&page_size=20&severity=low');
    const { result } = renderHook(() => useOutagesTableState());

    act(() => result.current.actions.setSeverity('critical'));
    const url = new URL(`http://test${pushMock.mock.calls.at(-1)[0]}`);
    expect(url.searchParams.get('page')).toBe('1');
    expect(url.searchParams.get('page_size')).toBe('20');
    expect(url.searchParams.get('severity')).toBe('critical');

    pushMock.mockReset();
    act(() => result.current.actions.setSearch('fiber cut'));
    expect(pushMock).toHaveBeenLastCalledWith('?page=1&page_size=20&severity=low&search=fiber+cut');
  });

  it('sets and clears sort state (reset path)', () => {
    searchParams = new URLSearchParams('page=3&page_size=10&sort_field=detected_at&sort_order=asc');
    const { result } = renderHook(() => useOutagesTableState());

    act(() => result.current.actions.setSort('severity', 'desc'));
    expect(pushMock).toHaveBeenLastCalledWith('?page=1&page_size=10&sort_field=severity&sort_order=desc');

    pushMock.mockReset();
    act(() => result.current.actions.clearSort());
    expect(pushMock).toHaveBeenLastCalledWith('?page=1&page_size=10');
  });
});
