'use client';

import {
  createContext,
  useCallback,
  useContext,
  useRef,
  useState,
  useEffect,
} from 'react';

const DURATION = 4000;

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

const ToastWithProgress = ({
  toast,
  onDismiss,
}: {
  toast: Toast;
  onDismiss: () => void;
}) => {
  const [isPaused, setIsPaused] = useState(false);
  const [width, setWidth] = useState(100);
  const remaining = useRef(DURATION);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const start = useRef(0);

  const variantClass: Record<ToastVariant, string> = {
    success: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    error: 'border-red-200 bg-red-50 text-red-700',
    info: 'border-slate-200 bg-white text-slate-800',
  };

  const resume = useCallback(() => {
    start.current = Date.now();
    timer.current = setTimeout(onDismiss, remaining.current);
    setIsPaused(false);
  }, [onDismiss]);

  const pause = useCallback(() => {
    clearTimeout(timer.current);
    remaining.current -= Date.now() - start.current;
    setIsPaused(true);
  }, []);

  useEffect(() => {
    // Check if user prefers reduced motion
    if (prefersReducedMotion()) {
      // Reduced-motion users do not need an animated countdown.
      return;
      // If reduced motion is preferred, set width to 0 immediately without animation
      const resetTimer = window.setTimeout(() => setWidth(0), 0);
      return () => window.clearTimeout(resetTimer);
    }

    let frame: number;
    if (!isPaused) {
      const animate = () => {
        const timePassed = Date.now() - start.current;
        const newWidth = 100 - (timePassed / remaining.current) * 100;
        setWidth(newWidth);
        if (newWidth > 0) {
          frame = requestAnimationFrame(animate);
        }
      };
      frame = requestAnimationFrame(animate);
    }
    return () => cancelAnimationFrame(frame);
  }, [isPaused]);

  useEffect(() => {
    // Check if user prefers reduced motion
    if (prefersReducedMotion()) {
      // If reduced motion is preferred, dismiss toast immediately
      setTimeout(onDismiss, 100);
      return;
    }

    start.current = Date.now();
    timer.current = setTimeout(onDismiss, remaining.current);
    return () => {
      clearTimeout(timer.current);
      remaining.current -= Date.now() - start.current;
    };
  }, [onDismiss]);

  return (
    <div
      onMouseEnter={pause}
      onMouseLeave={resume}
      className={`relative flex items-center justify-between gap-4 overflow-hidden rounded-lg border px-4 py-3 text-sm shadow-md ${variantClass[toast.variant]}`}
    >
      <span>{toast.message}</span>
      <button
        aria-label="Dismiss"
        onClick={onDismiss}
        className="shrink-0 opacity-60 hover:opacity-100"
      >
        ×
      </button>
      <div
        style={{ width: `${width}%` }}
        className="absolute bottom-0 left-0 h-1 bg-black/20 motion-reduce:hidden transition-[width] duration-75 ease-linear motion-reduce:transition-none"
      />
    </div>
  );
};

type ToastVariant = 'success' | 'error' | 'info';

interface Toast {
  id: number;
  message: string;
  variant: ToastVariant;
}

export interface Notification extends Toast {
  read: boolean;
}

interface ToastContextValue {
  notifications: Notification[];
  markAllAsRead: () => void;
  toast: (message: string, variant?: ToastVariant) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

/**
 * Provides toast notifications and notification history to its descendants.
 * Place this provider around the part of the app that needs to call `useToast`.
 *
 * @example
 * <ToastProvider>
 *   <App />
 * </ToastProvider>
 */
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [announcement, setAnnouncement] = useState('');
  const counter = useRef(0);
  const lastAnnounced = useRef('');
  const announcementReset = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined
  );
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const markAllAsRead = useCallback(() => {
    setNotifications((items) => items.map((item) => ({ ...item, read: true })));
  }, []);

  useEffect(() => {
    const clear = () => {
      setNotifications([]);
      setToasts([]);
      setAnnouncement('');
      lastAnnounced.current = '';
    };
    window.addEventListener('auth:logout', clear);
    return () => window.removeEventListener('auth:logout', clear);
  }, []);

  useEffect(() => {
    return () => {
      clearTimeout(announcementReset.current);
    };
  }, []);

  const toast = useCallback(
    (message: string, variant: ToastVariant = 'info') => {
      const id = ++counter.current;
      setToasts((prev) => [...prev, { id, message, variant }]);
      setNotifications((prev) =>
        [{ id, message, variant, read: false }, ...prev].slice(0, 50)
      );

      // Route toast confirmations through a dedicated polite live region so
      // screen readers announce them once, including success and error toasts.
      // Identical consecutive messages are treated as duplicate announcements.
      if (message !== lastAnnounced.current) {
        lastAnnounced.current = message;
        // Clear first so the same text announced again later is still spoken.
        setAnnouncement('');
        queueMicrotask(() => setAnnouncement(message));
        clearTimeout(announcementReset.current);
        announcementReset.current = setTimeout(() => {
          lastAnnounced.current = '';
          setAnnouncement('');
        }, DURATION);
      }
    },
    []
  );

  const onDismiss = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  return (
    <ToastContext.Provider value={{ toast, notifications, markAllAsRead }}>
      {children}
      <div
        data-testid="toast-announcer"
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className="sr-only"
      >
        {announcement}
      </div>
      <div
        role="region"
        aria-label="Notifications"
        className="fixed bottom-4 right-4 z-[100] flex flex-col gap-2"
      >
        {toasts.map((t) => (
          <ToastWithProgress
            key={t.id}
            toast={t}
            onDismiss={() => onDismiss(t.id)}
          />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

/**
 * Returns the toast function from the nearest `ToastProvider`.
 * Messages default to the `info` variant; `success` and `error` are also
 * supported. Calling this outside a provider throws an error.
 *
 * @example
 * const toast = useToast();
 * toast('Changes saved', 'success');
 */
export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx.toast;
}

/**
 * Returns the provider's notification history and a function to mark all
 * notifications as read. Calling this outside a `ToastProvider` throws.
 */
export function useNotifications() {
  const ctx = useContext(ToastContext);
  if (!ctx)
    throw new Error('useNotifications must be used within ToastProvider');
  return { notifications: ctx.notifications, markAllAsRead: ctx.markAllAsRead };
}
