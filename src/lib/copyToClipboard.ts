/**
 * Clipboard helper for values operators must retype elsewhere.
 *
 * Uses the async Clipboard API when available and falls back to a transient
 * textarea plus `document.execCommand('copy')` for older embedded webviews
 * and test environments, so a missing `navigator.clipboard` never surfaces as
 * a dead copy button.
 *
 * Closes #1149 — copy-to-clipboard for webhook secret/token displays.
 */

export async function copyTextToClipboard(value: string): Promise<boolean> {
  if (!value) return false;

  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch {
    // Fall through to the legacy path instead of failing the copy outright.
  }

  try {
    const area = document.createElement('textarea');
    area.value = value;
    area.setAttribute('readonly', 'true');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const copied = document.execCommand('copy');
    area.remove();
    return copied;
  } catch {
    return false;
  }
}
