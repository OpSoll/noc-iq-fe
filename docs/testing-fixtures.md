# Local Mock & Test Data Usage

This document covers how to use the project's local mock and test data fixtures,
and documents the test strategies for `OfflineBanner` and `RouteGuard`.

---

## Overview

Tests in this project use **Vitest** with **React Testing Library**. Mock data lives
alongside the components or in `src/__mocks__/`. HTTP requests are intercepted with
**MSW** (Mock Service Worker) using handlers defined in `src/mocks/handlers.ts`.

---

## Fixture Locations

| Path                          | Purpose                                      |
| ----------------------------- | -------------------------------------------- |
| `src/mocks/handlers.ts`       | MSW request handlers for all API routes      |
| `src/mocks/server.ts`         | Node-side MSW server wired into Vitest setup |
| `src/__fixtures__/wallet.ts`  | Reusable wallet object stubs                 |
| `src/__fixtures__/session.ts` | Auth session and user stubs                  |

---

## Using Fixtures in Tests

```ts
import { mockWallet, mockWalletStatus } from '@/__fixtures__/wallet';

it('renders wallet address', () => {
  render(<WalletAddress address={mockWallet.public_key} />);
  expect(screen.getByText(mockWallet.public_key)).toBeInTheDocument();
});
```

Override only the fields relevant to the test scenario; spread the base fixture
for everything else:

```ts
const frozenWallet = { ...mockWallet, funded: false, trustline_ready: false };
```

---

## OfflineBanner — Reconnect Behavior (#1200)

`OfflineBanner` listens to `window` `online`/`offline` events and shows a banner
when the browser goes offline. The reconnect path is tested by:

1. Rendering `<OfflineBanner />`.
2. Firing `window.dispatchEvent(new Event('offline'))` to trigger the banner.
3. Asserting the banner text is visible.
4. Firing `window.dispatchEvent(new Event('online'))` to simulate reconnect.
5. Asserting the banner is no longer rendered (or shows a "reconnected" message).

```ts
it('hides banner after reconnect', async () => {
  render(<OfflineBanner />);
  act(() => window.dispatchEvent(new Event('offline')));
  expect(screen.getByRole('alert')).toBeInTheDocument();
  act(() => window.dispatchEvent(new Event('online')));
  await waitForElementToBeRemoved(() => screen.queryByRole('alert'));
});
```

---

## RouteGuard — Redirect / Allow Behavior (#1199)

`RouteGuard` wraps protected routes and redirects unauthenticated users to `/login`.
Tests use a mock router and a controllable auth context:

```ts
it('redirects unauthenticated users', () => {
  renderWithRouter(<RouteGuard><Dashboard /></RouteGuard>, { auth: null });
  expect(mockRouter.push).toHaveBeenCalledWith('/login');
});

it('renders children for authenticated users', () => {
  renderWithRouter(<RouteGuard><Dashboard /></RouteGuard>, { auth: mockSession });
  expect(screen.getByTestId('dashboard')).toBeInTheDocument();
});
```

`renderWithRouter` is a test helper in `src/test-utils/renderWithRouter.tsx` that
wraps the component in the app's `AuthProvider` and a memory router.

---

## Running Tests

```bash
pnpm test          # run all tests once
pnpm test:watch    # watch mode
pnpm test:coverage # coverage report
```
