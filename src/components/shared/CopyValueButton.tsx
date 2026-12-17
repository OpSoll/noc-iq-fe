'use client';

import { useEffect, useRef, useState } from 'react';

import { copyTextToClipboard } from '@/lib/copyToClipboard';
import { cn } from '@/lib/utils';

export interface CopyValueButtonProps {
  /** Exact text placed on the clipboard. */
  value: string;
  /** Idle button text; defaults to "Copy". */
  label?: string;
  /** Confirmation text shown after a successful copy. */
  copiedLabel?: string;
  /** Announced label for assistive technology. */
  ariaLabel?: string;
  testId?: string;
  className?: string;
  /** How long the confirmation text stays visible, in milliseconds. */
  copiedDurationMs?: number;
}

/**
 * Copy-to-clipboard button for one-time values such as webhook signing
 * secrets and endpoint tokens. Shows a transient "Copied" confirmation and
 * falls back transparently when the async Clipboard API is unavailable.
 *
 * Closes #1149 — copy-to-clipboard for webhook endpoint secret/token display.
 */
export function CopyValueButton({
  value,
  label = 'Copy',
  copiedLabel = 'Copied',
  ariaLabel,
  testId,
  className,
  copiedDurationMs = 2000,
}: CopyValueButtonProps) {
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const timer = timerRef;
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  const handleCopy = async () => {
    const ok = await copyTextToClipboard(value);
    setCopied(ok);
    setFailed(!ok);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      setCopied(false);
      setFailed(false);
    }, copiedDurationMs);
  };

  return (
    <button
      type="button"
      onClick={() => void handleCopy()}
      aria-label={ariaLabel ?? (copied ? copiedLabel : label)}
      data-testid={testId}
      data-state={copied ? 'copied' : failed ? 'failed' : 'idle'}
      className={cn(
        'rounded-md border px-2 py-1 text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500',
        failed
          ? 'border-red-300 bg-red-50 text-red-700'
          : copied
            ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
            : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50',
        className
      )}
    >
      {failed ? 'Copy failed' : copied ? copiedLabel : label}
    </button>
  );
}

export default CopyValueButton;
