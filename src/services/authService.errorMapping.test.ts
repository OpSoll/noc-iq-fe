import { beforeEach, describe, expect, it, vi } from 'vitest';

const { post, getRefreshToken, setTokens } = vi.hoisted(() => ({
  post: vi.fn(),
  getRefreshToken: vi.fn(),
  setTokens: vi.fn(),
}));

vi.mock('@/lib/api', () => ({
  api: { post },
  getRefreshToken,
  setTokens,
}));

import { mapAuthError, refreshAccessToken } from './auth.service';

/**
 * #1144 — Auth service: refresh flow and API error mapping.
 */
describe('auth service error mapping (#1144)', () => {
  beforeEach(() => {
    post.mockReset();
    getRefreshToken.mockReset();
    setTokens.mockReset();
  });

  it('exchanges a refresh token and stores the new pair', async () => {
    getRefreshToken.mockReturnValue('refresh-1');
    post.mockResolvedValueOnce({
      data: { access_token: 'access-2', refresh_token: 'refresh-2' },
    });

    await expect(refreshAccessToken()).resolves.toBe('access-2');
    expect(post).toHaveBeenCalledWith('/auth/refresh', {
      refresh_token: 'refresh-1',
    });
    expect(setTokens).toHaveBeenCalledWith('access-2', 'refresh-2');
  });

  it('fails fast when no refresh token is stored', async () => {
    getRefreshToken.mockReturnValue(null);

    await expect(refreshAccessToken()).rejects.toThrow('No refresh token');
    expect(post).not.toHaveBeenCalled();
  });

  it('propagates API failures so callers can map them', async () => {
    getRefreshToken.mockReturnValue('refresh-1');
    const apiError = { response: { status: 401, data: {} } };
    post.mockRejectedValueOnce(apiError);

    await expect(refreshAccessToken()).rejects.toBe(apiError);
  });

  it('rejects malformed refresh payloads instead of storing undefined', async () => {
    getRefreshToken.mockReturnValue('refresh-1');
    post.mockResolvedValueOnce({ data: { access_token: 'access-2' } });

    await expect(refreshAccessToken()).rejects.toThrow();
    expect(setTokens).not.toHaveBeenCalled();
  });

  it('maps session expiry regardless of the error shape', () => {
    expect(
      mapAuthError({ response: { status: 401, data: { message: 'stale' } } })
    ).toBe('Session expired. Please sign in again.');
    // The API client already normalizes some failures to Error objects that
    // carry the status directly on the error.
    expect(
      mapAuthError(
        Object.assign(new Error('Session expired.'), { status: 401 })
      )
    ).toBe('Session expired. Please sign in again.');
  });

  it('maps permission failures', () => {
    expect(mapAuthError({ response: { status: 403 } })).toBe(
      'You do not have permission to do that.'
    );
  });

  it('joins 422 validation details into one message', () => {
    expect(
      mapAuthError({
        response: {
          status: 422,
          data: { detail: [{ msg: 'email is invalid' }] },
        },
      })
    ).toBe('email is invalid');
    expect(mapAuthError({ response: { status: 422 } })).toBe(
      'Invalid sign-in details.'
    );
  });

  it('prefers the endpoint message for unexpected statuses, then defaults', () => {
    expect(
      mapAuthError({ response: { status: 503, data: { message: 'IdP down' } } })
    ).toBe('IdP down');
    expect(mapAuthError(new Error('offline before sign-in'))).toBe(
      'offline before sign-in'
    );
    expect(mapAuthError(null)).toBe('Authentication failed. Please try again.');
  });
});
