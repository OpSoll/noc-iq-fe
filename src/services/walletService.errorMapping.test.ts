import { beforeEach, describe, expect, it, vi } from 'vitest';

const { get, post } = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
}));

vi.mock('@/lib/api', () => ({
  api: { get, post },
}));

import {
  createWallet,
  getWalletBalance,
  getWalletDetail,
  getWalletStatus,
  linkWallet,
  mapWalletError,
  parseWalletResponse,
} from './wallet';

/**
 * #1145 — Wallet service: response parsing and API error mapping.
 */
describe('wallet service error mapping (#1145)', () => {
  beforeEach(() => {
    get.mockReset();
    post.mockReset();
  });

  it('maps every wallet error code to an operator-readable message', () => {
    expect(mapWalletError({ code: 'WALLET_NOT_FOUND' })).toBe(
      'Wallet not found for this user.'
    );
    expect(mapWalletError({ code: 'WALLET_ALREADY_EXISTS' })).toBe(
      'A wallet already exists for this user.'
    );
    expect(mapWalletError({ code: 'TRUSTLINE_NOT_READY' })).toBe(
      'Wallet trustline is not ready yet.'
    );
    expect(mapWalletError({ code: 'WALLET_INACTIVE' })).toBe(
      'This wallet is inactive.'
    );
    expect(mapWalletError({ code: 'INSUFFICIENT_FUNDS' })).toBe(
      'Insufficient funds in wallet.'
    );
  });

  it('accepts error_code as an alias for code', () => {
    expect(mapWalletError({ error_code: 'WALLET_NOT_FOUND' })).toBe(
      'Wallet not found for this user.'
    );
  });

  it('passes endpoint messages through when no code matches', () => {
    expect(
      mapWalletError({ code: 'UNMAPPED', message: 'stellar horizon 504' })
    ).toBe('stellar horizon 504');
  });

  it('ignores non-string messages and falls back to a generic message', () => {
    expect(mapWalletError({ code: 'UNMAPPED', message: 42 })).toBe(
      'An unexpected wallet error occurred.'
    );
    expect(mapWalletError('network hiccup')).toBe(
      'An unexpected wallet error occurred.'
    );
    expect(mapWalletError(null)).toBe('An unexpected wallet error occurred.');
  });

  it('maps errors thrown by the wallet endpoints', async () => {
    const apiError = { code: 'WALLET_NOT_FOUND' };
    get.mockRejectedValueOnce(apiError);

    const rejection = await getWalletDetail('user-1').then(
      () => null,
      (err: unknown) => err
    );
    expect(rejection).toBe(apiError);
    expect(mapWalletError(rejection)).toBe('Wallet not found for this user.');
  });
});

describe('wallet service response parsing (#1145)', () => {
  beforeEach(() => {
    get.mockReset();
    post.mockReset();
  });

  it('returns parsed payloads when every required field is present', () => {
    const data = { user_id: 'u1', public_key: 'GKEY' };
    expect(parseWalletResponse(data, ['user_id', 'public_key'])).toBe(data);
  });

  it('names the first missing required field', () => {
    expect(() =>
      parseWalletResponse({ user_id: 'u1' }, ['user_id', 'public_key'])
    ).toThrow('Invalid wallet response: missing field "public_key"');
  });

  it('rejects non-object payloads', () => {
    expect(() => parseWalletResponse(null, ['user_id'])).toThrow(
      'Invalid wallet response: expected an object'
    );
    expect(() => parseWalletResponse('GKEY', ['user_id'])).toThrow(
      'Invalid wallet response: expected an object'
    );
  });

  it('keeps endpoint shapes and params stable across the wallet calls', async () => {
    const wallet = {
      user_id: 'u1',
      public_key: 'GKEY',
      created_at: '2026-01-01T00:00:00Z',
      last_updated: '2026-01-02T00:00:00Z',
      funded: true,
      active: true,
      trustline_ready: false,
    };

    get.mockResolvedValue({ data: wallet });
    await expect(getWalletDetail('u1')).resolves.toBe(wallet);
    expect(get).toHaveBeenCalledWith('/wallets/u1', { signal: undefined });

    await expect(getWalletStatus('u1')).resolves.toMatchObject({
      user_id: 'u1',
      public_key: 'GKEY',
    });

    const balance = {
      address: 'GKEY',
      balances: {
        native: { balance: '10', asset_type: 'native' },
      },
      last_updated: '2026-01-02T00:00:00Z',
    };
    get.mockResolvedValueOnce({ data: balance });
    await expect(getWalletBalance('GKEY')).resolves.toBe(balance);
    expect(get).toHaveBeenCalledWith('/wallets/GKEY/balance', {
      signal: undefined,
    });

    post.mockResolvedValueOnce({ data: wallet });
    await expect(
      linkWallet({ user_id: 'u1', public_key: 'GKEY' })
    ).resolves.toBe(wallet);
    expect(post).toHaveBeenCalledWith('/wallets/link', {
      user_id: 'u1',
      public_key: 'GKEY',
    });

    post.mockResolvedValueOnce({ data: wallet });
    await expect(createWallet({ user_id: 'u1' })).resolves.toBe(wallet);
    expect(post).toHaveBeenCalledWith('/wallets/create', { user_id: 'u1' });
  });

  it('forwards abort signals to detail and status reads', async () => {
    const controller = new AbortController();
    get.mockResolvedValue({ data: {} });

    await getWalletDetail('u1', { signal: controller.signal });
    expect(get).toHaveBeenCalledWith('/wallets/u1', {
      signal: controller.signal,
    });

    await getWalletStatus('u1', { signal: controller.signal });
    expect(get).toHaveBeenCalledWith('/wallets/u1/status', {
      signal: controller.signal,
    });
  });
});
