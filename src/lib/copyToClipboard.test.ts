import { describe, expect, it, vi } from 'vitest';

import { copyTextToClipboard } from '@/lib/copyToClipboard';

/** jsdom exposes a read-only `navigator`, so the clipboard is redefined. */
function stubClipboard(writeText?: (value: string) => Promise<void>) {
  Object.defineProperty(navigator, 'clipboard', {
    value: writeText ? { writeText } : undefined,
    configurable: true,
  });
}

describe('copyTextToClipboard', () => {
  it('writes the value through the async clipboard API', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    stubClipboard(writeText);

    await expect(copyTextToClipboard('whsec_ABCDEFGHIJKLMNOP')).resolves.toBe(
      true
    );
    expect(writeText).toHaveBeenCalledWith('whsec_ABCDEFGHIJKLMNOP');
  });

  it('falls back to execCommand when the clipboard API is missing', async () => {
    stubClipboard(undefined);
    const execCommand = vi.fn().mockReturnValue(true);
    document.execCommand =
      execCommand as unknown as typeof document.execCommand;

    await expect(copyTextToClipboard('whsec_FALLBACK')).resolves.toBe(true);
    expect(execCommand).toHaveBeenCalledWith('copy');
  });

  it('reports failure when every copy strategy fails', async () => {
    stubClipboard(undefined);
    document.execCommand = vi
      .fn()
      .mockReturnValue(false) as unknown as typeof document.execCommand;

    await expect(copyTextToClipboard('whsec_BLOCKED')).resolves.toBe(false);
  });

  it('refuses to copy an empty value', async () => {
    const writeText = vi.fn();
    stubClipboard(writeText);

    await expect(copyTextToClipboard('')).resolves.toBe(false);
    expect(writeText).not.toHaveBeenCalled();
  });
});
