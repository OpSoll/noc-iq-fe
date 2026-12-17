import { api } from '@/lib/api';

export interface Wallet {
  user_id: string;
  public_key: string;
  created_at: string;
  last_updated: string;
  funded: boolean;
  active: boolean;
  trustline_ready: boolean;
  message?: string;
}

export interface WalletStatus {
  user_id: string;
  public_key: string;
  funded: boolean;
  trustline_ready: boolean;
  usable: boolean;
  active: boolean;
  last_updated: string;
}

export interface WalletBalance {
  address: string;
  balances: Record<
    string,
    {
      balance: string;
      asset_type: string;
      asset_code?: string;
      asset_issuer?: string;
    }
  >;
  last_updated: string;
}

export interface CreateWalletPayload {
  user_id: string;
}

export interface LinkWalletPayload {
  user_id: string;
  public_key: string;
  funded?: boolean;
  trustline_ready?: boolean;
}

export async function getWalletDetail(
  userId: string,
  options?: { signal?: AbortSignal }
): Promise<Wallet> {
  const { data } = await api.get<Wallet>(`/wallets/${userId}`, {
    signal: options?.signal,
  });
  return data;
}

export async function getWalletStatus(
  userId: string,
  options?: { signal?: AbortSignal }
): Promise<WalletStatus> {
  const { data } = await api.get<WalletStatus>(`/wallets/${userId}/status`, {
    signal: options?.signal,
  });
  return data;
}

export async function getWalletBalance(
  address: string,
  options?: { signal?: AbortSignal }
): Promise<WalletBalance> {
  const { data } = await api.get<WalletBalance>(`/wallets/${address}/balance`, {
    signal: options?.signal,
  });
  return data;
}

export async function createWallet(
  payload: CreateWalletPayload
): Promise<Wallet> {
  const { data } = await api.post<Wallet>('/wallets/create', payload);
  return data;
}

export async function linkWallet(payload: LinkWalletPayload): Promise<Wallet> {
  const { data } = await api.post<Wallet>('/wallets/link', payload);
  return data;
}

// #1196 — Type-safe API response parser for wallet endpoints
export function parseWalletResponse<T extends object>(
  data: unknown,
  requiredKeys: (keyof T)[]
): T {
  if (typeof data !== 'object' || data === null) {
    throw new Error('Invalid wallet response: expected an object');
  }
  for (const key of requiredKeys) {
    if (!((key as string) in data)) {
      throw new Error(
        `Invalid wallet response: missing field "${String(key)}"`
      );
    }
  }
  return data as T;
}

// #1197 — Error mapping for wallet service errors
export function mapWalletError(error: unknown): string {
  if (typeof error === 'object' && error !== null) {
    const e = error as Record<string, unknown>;
    const code = e['code'] ?? e['error_code'];
    if (code === 'WALLET_NOT_FOUND') return 'Wallet not found for this user.';
    if (code === 'WALLET_ALREADY_EXISTS')
      return 'A wallet already exists for this user.';
    if (code === 'TRUSTLINE_NOT_READY')
      return 'Wallet trustline is not ready yet.';
    if (code === 'WALLET_INACTIVE') return 'This wallet is inactive.';
    if (code === 'INSUFFICIENT_FUNDS') return 'Insufficient funds in wallet.';
    const message = e['message'];
    if (typeof message === 'string' && message.length > 0) return message;
  }
  return 'An unexpected wallet error occurred.';
}
