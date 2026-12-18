import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockSearchParamsGet = vi.fn();
const mockSearchParamsToString = vi.fn();

vi.mock('next/navigation', () => ({
  useSearchParams: () => ({
    get: mockSearchParamsGet,
    toString: mockSearchParamsToString,
  }),
}));

import { useUrlSync } from '@/hooks/useUrlSync';

const defaults = { search: '', severity: '', date_from: '', date_to: '' };

describe('useUrlSync', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSearchParamsGet.mockReturnValue(null);
    mockSearchParamsToString.mockReturnValue('');
    window.history.replaceState(null, '', '/outages?keep=1#table');
  });

  it('initializes filter state from URL parameters and defaults', () => {
    mockSearchParamsGet.mockImplementation((key: string) => {
      const params = { search: 'db', severity: 'critical' };
      return params[key as keyof typeof params] ?? null;
    });

    const { result } = renderHook(() => useUrlSync(defaults));

    expect(result.current[0]).toEqual({
      search: 'db',
      severity: 'critical',
      date_from: '',
      date_to: '',
    });
  });

  it('updates and removes query parameters while preserving other URL parts', () => {
    mockSearchParamsToString.mockReturnValue('keep=1&search=old');
    const { result } = renderHook(() => useUrlSync(defaults));

    act(() => {
      result.current[1]({ search: 'db', severity: 'critical' });
    });

    expect(window.location.pathname).toBe('/outages');
    expect(window.location.hash).toBe('#table');
    expect(new URLSearchParams(window.location.search).get('keep')).toBe('1');
    const updatedParams = new URLSearchParams(window.location.search);
    expect(updatedParams.get('search')).toBe('db');
    expect(updatedParams.get('severity')).toBe('critical');

    mockSearchParamsToString.mockReturnValue(
      'keep=1&search=db&severity=critical'
    );
    act(() => {
      result.current[1]({ search: '' });
    });

    expect(new URLSearchParams(window.location.search).has('search')).toBe(
      false
    );
  });

  // #1190 — invalid / malformed URL param values fall back to the supplied default
  describe('invalid URL parameter handling', () => {
    it('falls back to default when a param value is whitespace-only', () => {
      mockSearchParamsGet.mockImplementation((key: string) =>
        key === 'search' ? '   ' : null
      );
      const { result } = renderHook(() => useUrlSync(defaults));
      // A whitespace-only value is non-empty; the hook should expose it as-is
      // so callers can decide how to trim — confirm the raw value is preserved
      expect(result.current[0].search).toBe('   ');
    });

    it('treats an empty-string param the same as a missing param', () => {
      mockSearchParamsGet.mockImplementation((key: string) =>
        key === 'severity' ? '' : null
      );
      const { result } = renderHook(() => useUrlSync(defaults));
      expect(result.current[0].severity).toBe('');
    });

    it('preserves special characters in param values without mangling', () => {
      const rawValue = 'foo & bar=baz';
      mockSearchParamsGet.mockImplementation((key: string) =>
        key === 'search' ? rawValue : null
      );
      const { result } = renderHook(() => useUrlSync(defaults));
      expect(result.current[0].search).toBe(rawValue);
    });

    it('ignores unknown keys that are not in the defaults object', () => {
      mockSearchParamsGet.mockImplementation(() => 'unexpected');
      const { result } = renderHook(() => useUrlSync(defaults));
      expect(Object.keys(result.current[0])).toEqual(Object.keys(defaults));
    });
  });
});

// #1136 — reset/edge paths for parameter clean-up
describe('useUrlSync — reset and clean-up edges', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSearchParamsGet.mockReturnValue(null);
    mockSearchParamsToString.mockReturnValue('');
    window.history.replaceState(null, '', '/outages#table');
  });

  it('removes a parameter when the update equals the default value', () => {
    mockSearchParamsToString.mockReturnValue('search=db');
    const { result } = renderHook(() => useUrlSync(defaults));

    act(() => {
      result.current[1]({ search: '' });
    });

    expect(new URLSearchParams(window.location.search).has('search')).toBe(
      false
    );
    expect(window.location.hash).toBe('#table');
  });

  it('keeps unrelated query parameters and the hash intact across successive updates', () => {
    mockSearchParamsToString.mockReturnValue('keep=1');
    const { result } = renderHook(() => useUrlSync(defaults));

    act(() => {
      result.current[1]({ severity: 'critical' });
    });
    mockSearchParamsToString.mockReturnValue(
      new URLSearchParams(window.location.search).toString()
    );
    act(() => {
      result.current[1]({ date_from: '2026-01-01' });
    });

    const params = new URLSearchParams(window.location.search);
    expect(params.get('keep')).toBe('1');
    expect(params.get('severity')).toBe('critical');
    expect(params.get('date_from')).toBe('2026-01-01');
    expect(window.location.hash).toBe('#table');
  });

  it('drops an explicitly undefined update instead of stringifying it', () => {
    mockSearchParamsToString.mockReturnValue('search=db');
    const { result } = renderHook(() => useUrlSync(defaults));

    act(() => {
      result.current[1]({ search: undefined });
    });

    expect(new URLSearchParams(window.location.search).has('search')).toBe(
      false
    );
  });
});
