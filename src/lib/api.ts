import axios, { type AxiosRequestConfig } from 'axios';
import { getCorrelationId } from '@/lib/telemetry/tracer';
import { networkEvents } from '@/lib/network-events';

export const TOKEN_KEY = 'noc_access_token';
export const REFRESH_KEY = 'noc_refresh_token';

export function getAccessToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(TOKEN_KEY);
}

export function getRefreshToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(REFRESH_KEY);
}

export function setTokens(access: string, refresh: string): void {
  localStorage.setItem(TOKEN_KEY, access);
  localStorage.setItem(REFRESH_KEY, refresh);
}

export function clearTokens(): void {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(REFRESH_KEY);
}

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:8000/api/v1';

if (!process.env.NEXT_PUBLIC_API_BASE_URL) {
  console.warn(
    '[API] NEXT_PUBLIC_API_BASE_URL is not set — API calls will fail. Check your .env.local file.'
  );
}

export const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15_000,
  headers: {
    'Content-Type': 'application/json',
  },
  withCredentials: true,
});

// Attach stored access token and correlation ID to every request
api.interceptors.request.use((config) => {
  const token = getAccessToken();
  if (token && config.headers) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  const correlationId = getCorrelationId();
  if (correlationId && config.headers) {
    config.headers['X-Correlation-ID'] = correlationId;
  }
  return config;
});

// Single-flight refresh state
let refreshPromise: Promise<string> | null = null;
type RetryableAxiosRequestConfig = AxiosRequestConfig & {
  _retry?: boolean;
};

async function doRefresh(): Promise<string> {
  const refreshToken = getRefreshToken();
  if (!refreshToken) throw new Error('No refresh token');

  const res = await axios.post<{ access_token: string; refresh_token: string }>(
    `${API_BASE_URL}/auth/refresh`,
    { refresh_token: refreshToken }
  );
  setTokens(res.data.access_token, res.data.refresh_token);
  return res.data.access_token;
}

// Auto-refresh on 401 with single-flight dedup
api.interceptors.response.use(
  (res) => {
    // On successful response, notify that we are online
    networkEvents.emit(true);
    return res;
  },
  async (err: unknown) => {
    const axiosErr = err as {
      response?: { status?: number };
      config?: object;
      code?: string;
    };
    const config = axiosErr?.config;

    // Handle network errors (e.g., backend unreachable)
    if (axiosErr.code === 'ECONNABORTED' || axiosErr.code === 'ERR_NETWORK') {
      networkEvents.emit(false);
      return Promise.reject(normalizeApiError(err));
    }

    const requestConfig = config as RetryableAxiosRequestConfig | undefined;

    if (
      axiosErr?.response?.status === 401 &&
      requestConfig &&
      !requestConfig._retry
    ) {
      requestConfig._retry = true;
      try {
        if (!refreshPromise) {
          refreshPromise = doRefresh().finally(() => {
            refreshPromise = null;
          });
        }
        const newToken = await refreshPromise;
        const cfg = requestConfig as {
          headers?: Record<string, string>;
        };
        const headers = cfg.headers ?? {};
        cfg.headers = {
          ...headers,
          Authorization: `Bearer ${newToken}`,
        };
        return api(requestConfig);
      } catch {
        clearTokens();
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new Event('auth:logout'));
        }
        return Promise.reject(
          Object.assign(new Error('Session expired. Please sign in again.'), {
            status: 401,
          })
        );
      }
    }

    if (axiosErr?.response?.status === 401 && requestConfig?._retry) {
      clearTokens();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('auth:logout'));
      }
      return Promise.reject(
        Object.assign(new Error('Session expired. Please sign in again.'), {
          status: 401,
        })
      );
    }

    return Promise.reject(normalizeApiError(err));
  }
);

export type ApiErrorKind = 'auth' | 'validation' | 'not_found' | 'unknown';

export interface NormalizedApiError {
  message: string;
  kind: ApiErrorKind;
  status?: number;
}

export function normalizeApiError(err: unknown): NormalizedApiError {
  const e = err as {
    response?: {
      status?: number;
      data?: { detail?: string | { msg: string }[]; message?: string };
    };
    message?: string;
  };
  const status = e?.response?.status;
  const detail = e?.response?.data?.detail;
  const message = Array.isArray(detail)
    ? detail.map((d) => d.msg).join('; ')
    : (detail ??
      e?.response?.data?.message ??
      e?.message ??
      'Unexpected API error');

  const kind: ApiErrorKind =
    status === 401 || status === 403
      ? 'auth'
      : status === 422
        ? 'validation'
        : status === 404
          ? 'not_found'
          : 'unknown';

  return { message, kind, status };
}
