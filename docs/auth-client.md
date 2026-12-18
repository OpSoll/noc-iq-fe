# API Client & Auth Token Flow

> Covers issues #1184 (API client + auth token flow) and #1183 (frontend route map and ownership).

---

## 1. API Client Overview

The API client lives in `src/lib/api.ts` and is built on [axios](https://axios-http.com/).

**Base URL**

Resolved at startup from the environment variable `NEXT_PUBLIC_API_BASE_URL`. Falls back to `http://localhost:8000/api/v1` when the variable is unset.

```ts
const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:8000/api/v1';

export const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15_000,
  headers: { 'Content-Type': 'application/json' },
  withCredentials: true,
});
```

**Interceptors**

| Interceptor                    | Direction | Purpose                                                                 |
| ------------------------------ | --------- | ----------------------------------------------------------------------- |
| Request interceptor            | Outgoing  | Attaches `Authorization: Bearer <token>` and `X-Correlation-ID` headers |
| Response interceptor (success) | Incoming  | Emits a `networkEvents.emit(true)` signal to mark the app as online     |
| Response interceptor (error)   | Incoming  | Handles 401 refresh retry, network errors, and error normalisation      |

All requests pass through `normalizeApiError`, which maps HTTP status codes to one of four typed kinds: `auth`, `validation`, `not_found`, or `unknown`.

---

## 2. Auth Token Flow

**Token storage**

Tokens are stored in `localStorage` under two fixed keys:

| Key                 | Constant      | Value                                              |
| ------------------- | ------------- | -------------------------------------------------- |
| `noc_access_token`  | `TOKEN_KEY`   | Short-lived JWT sent on every request              |
| `noc_refresh_token` | `REFRESH_KEY` | Long-lived token used to obtain a new access token |

Helper functions — `getAccessToken`, `getRefreshToken`, `setTokens`, `clearTokens` — are exported from `src/lib/api.ts` for use across the codebase.

**Request attachment**

The request interceptor reads `noc_access_token` from `localStorage` and injects it as a `Bearer` token before every outgoing request. The correlation ID (from `src/lib/telemetry/tracer`) is attached in the same pass.

**Refresh on 401**

When any response returns HTTP 401 and the request has not already been retried (`_retry` flag), the interceptor:

1. Marks the original request config with `_retry = true`.
2. Calls `doRefresh()`, which POSTs the stored refresh token to `/auth/refresh`.
3. Uses a single-flight guard (`refreshPromise`) so that concurrent 401 errors trigger only one refresh call.
4. On success, stores the new token pair and replays the original request with the updated `Authorization` header.
5. On failure (refresh also returns an error), clears both tokens from `localStorage`, dispatches the global `auth:logout` event, and rejects the promise with a "Session expired" error.

This flow is tested in `src/lib/api.test.ts` (see issue #1185).

---

## 3. Frontend Route Map

All routes use the Next.js App Router under `src/app/`.

| Route                 | File                                  | Component / Page                         | Access        |
| --------------------- | ------------------------------------- | ---------------------------------------- | ------------- |
| `/`                   | `src/app/page.tsx`                    | `SLADashboardView`                       | Authenticated |
| `/outages`            | `src/app/outages/page.tsx`            | `OutagesPageClient` (via Suspense)       | Authenticated |
| `/outages/[id]`       | `src/app/outages/[id]/page.tsx`       | Outage detail view                       | Authenticated |
| `/outages/new`        | `src/app/outages/new/page.tsx`        | New outage form (client component)       | Authenticated |
| `/payments`           | `src/app/payments/page.tsx`           | `PaymentsView`                           | Authenticated |
| `/config`             | `src/app/config/page.tsx`             | Config settings page (client component)  | Authenticated |
| `/setting`            | `src/app/setting/page.tsx`            | User/account settings (client component) | Authenticated |
| `/login`              | `src/app/login/page.tsx`              | Login form (client component)            | Public        |
| `/register`           | `src/app/register/page.tsx`           | Registration form (client component)     | Public        |
| `/(auth)/logic`       | `src/app/(auth)/logic/page.tsx`       | Auth callback / token-exchange logic     | Public        |
| `/bulk-import`        | `src/app/bulk-import/page.tsx`        | Bulk import upload page                  | Authenticated |
| `/webhooks`           | `src/app/webhooks/page.tsx`           | Webhook management                       | Authenticated |
| `/admin/error-budget` | `src/app/admin/error-budget/page.tsx` | Admin error-budget view                  | Admin         |
| `/admin/wave5`        | `src/app/admin/wave5/page.tsx`        | Wave 5 admin dashboard                   | Admin         |

All authenticated routes rely on the token presence in `localStorage`; unauthenticated requests are caught by the 401 interceptor described in Section 2.
