import { resolveApiBaseUrl } from './apiBase';

export const env = {
  API_BASE_URL: resolveApiBaseUrl(),
};

export { DEFAULT_API_BASE_URL, resolveApiBaseUrl } from './apiBase';
