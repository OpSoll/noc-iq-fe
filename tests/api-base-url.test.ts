import { describe, expect, it } from 'vitest';

import { DEFAULT_API_BASE_URL, resolveApiBaseUrl } from '@/lib/config/env';

describe('resolveApiBaseUrl', () => {
  it('uses the configured NEXT_PUBLIC_API_BASE_URL when provided', () => {
    expect(resolveApiBaseUrl('https://api.example.com/v1')).toBe(
      'https://api.example.com/v1'
    );
  });

  it('falls back to the local backend default when missing or blank', () => {
    expect(resolveApiBaseUrl(undefined)).toBe(DEFAULT_API_BASE_URL);
    expect(resolveApiBaseUrl('   ')).toBe(DEFAULT_API_BASE_URL);
  });
});
