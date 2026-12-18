import { api, getRefreshToken, setTokens } from '@/lib/api';

export async function refreshAccessToken(): Promise<string> {
  const refreshToken = getRefreshToken();
  if (!refreshToken) throw new Error('No refresh token');
  const { data } = await api.post<{
    access_token: string;
    refresh_token: string;
  }>('/auth/refresh', {
    refresh_token: refreshToken,
  });
  const { access_token: accessToken, refresh_token: rotatedRefreshToken } =
    data ?? {};
  if (!accessToken || !rotatedRefreshToken) {
    throw new Error('Invalid refresh response: missing tokens.');
  }
  setTokens(accessToken, rotatedRefreshToken);
  return accessToken;
}

interface AuthErrorShape {
  status?: number;
  code?: string;
  message?: string;
  response?: {
    status?: number;
    data?: { message?: string; detail?: unknown };
  };
}

function detailToMessage(detail: unknown): string | undefined {
  if (Array.isArray(detail)) {
    const joined = detail
      .map((entry) => (entry as { msg?: string }).msg)
      .filter(Boolean)
      .join('; ');
    return joined || undefined;
  }
  return undefined;
}

/**
 * #1144 — Map raw auth API failures to operator-readable messages.
 *
 * Works on both shapes the app can see: axios errors (status under
 * `response`) and the `Error` objects the API client interceptor already
 * normalizes (status attached directly to the error).
 */
export function mapAuthError(error: unknown): string {
  const e = (error ?? {}) as AuthErrorShape;
  const status = e.status ?? e.response?.status;
  const data = e.response?.data;
  const message = detailToMessage(data?.detail) ?? data?.message ?? e.message;

  if (status === 401) return 'Session expired. Please sign in again.';
  if (status === 403) return 'You do not have permission to do that.';
  if (status === 422) return message ?? 'Invalid sign-in details.';
  if (status) return message ?? `Authentication request failed (${status}).`;
  return message ?? 'Authentication failed. Please try again.';
}
