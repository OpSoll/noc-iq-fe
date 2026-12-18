export const DEFAULT_API_BASE_URL = 'http://localhost:8000/api/v1';

export function resolveApiBaseUrl(
  value: string | undefined = process.env.NEXT_PUBLIC_API_BASE_URL
): string {
  const trimmed = value?.trim();
  return trimmed ? trimmed : DEFAULT_API_BASE_URL;
}
