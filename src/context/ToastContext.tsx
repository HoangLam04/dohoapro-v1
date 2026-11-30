import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';

export type ToastType = 'success' | 'info' | 'warn' | 'error';

export interface ToastAction {
  label: string;
  primary?: boolean;
  onClick?: () => void;
}

export interface ToastOptions {
  type?: ToastType;
  duration?: number;
  title?: string;
  closable?: boolean;
  id?: string;
  actions?: ToastAction[];
  onClose?: () => void;
}

interface ToastRecord extends ToastOptions {
  uid: string;
  message: string;
  type: ToastType;
  duration: number;
  closable: boolean;
  leaving?: boolean;
}

interface ToastContextValue {
  toast: (message: string, opts?: ToastOptions) => void;
  pillToast: (message: string) => void;
}

const ToastContext = createContext<ToastContextValue>({
  toast: () => {},
  pillToast: () => {},
});

const ICONS: Record<ToastType, string> = {
  success: 'fas fa-circle-check',
  info: 'fas fa-circle-info',
  warn: 'fas fa-triangle-exclamation',
  error: 'fas fa-circle-xmark',
};

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastRecord[]>([]);
  const [pillMsg, setPillMsg] = useState<string>('');
  const [pillOpen, setPillOpen] = useState(false);

  const dismiss = useCallback((uid: string) => {
    setToasts((prev) => prev.map((t) => (t.uid === uid ? { ...t, leaving: true } : t)));
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.uid !== uid));
    }, 420);
  }, []);

  const toast = useCallback((message: string, opts: ToastOptions = {}) => {
    const type: ToastType = opts.type || 'success';
    const duration = opts.duration === undefined ? 3200 : opts.duration;
    const closable = opts.closable !== undefined ? opts.closable : !(duration > 0);
    const uid = opts.id ? `id_${opts.id}` : `t_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

    setToasts((prev) => {
      const filtered = opts.id ? prev.filter((t) => t.uid !== uid) : prev;
      const next: ToastRecord[] = [
        { ...opts, uid, message, type, duration, closable, leaving: false },
        ...filtered,
      ];
      return next.slice(0, 4);
    });
  }, []);

  const pillToast = useCallback((message: string) => {
    setPillMsg(message);
    setPillOpen(true);
    setTimeout(() => setPillOpen(false), 2200);
  }, []);

  // Cookie & terms toast once (matches original DoHoa Pro behavior)
  useEffect(() => {
    const key = 'dp-cookie-ok';
    try {
      if (localStorage.getItem(key) || sessionStorage.getItem(`${key}-x`)) return;
    } catch {
      return;
    }
    const timer = setTimeout(() => {
      toast(
        'Chúng tôi sử dụng cookie để duy trì phiên đăng nhập an toàn và cải thiện trải nghiệm của bạn trên DoHoa Pro.',
        {
          type: 'info',
          title: 'Cookie & điều khoản',
          duration: 0,
          id: 'cookie',
          actions: [
            {
              label: 'Đồng ý',
              primary: true,
              onClick: () => {
                try {
                  localStorage.setItem(key, '1');
                } catch {
                  // ignore
                }
              },
            },
          ],
          onClose: () => {
            try {
              sessionStorage.setItem(`${key}-x`, '1');
            } catch {
              // ignore
            }
          },
        }
      );
    }, 1600);
    return () => clearTimeout(timer);
  }, [toast]);

  return (
    <ToastContext.Provider value={{ toast, pillToast }}>
      {children}
      <div className="dp-toasts" aria-live="polite">
        {toasts.map((t) => (
          <div
            key={t.uid}
            role="status"
            className={`dp-toast dp-${t.type} ${t.leaving ? 'is-out' : 'is-in'}`}
          >
            <i className={`dp-toast-ico ${ICONS[t.type]}`} aria-hidden="true" />
            <div className="dp-toast-body">
              {t.title && <strong>{t.title}</strong>}
              <span>{t.message}</span>
              {t.actions && t.actions.length > 0 && (
                <div className="dp-toast-actions">
                  {t.actions.map((a, idx) => (
                    <button
                      key={idx}
                      type="button"
                      className={`dp-toast-act ${a.primary ? 'is-primary' : ''}`}
                      onClick={() => {
                        a.onClick?.();
                        dismiss(t.uid);
                      }}
                    >
                      {a.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
            {t.closable && (
              <button
                type="button"
                className="dp-toast-x"
                aria-label="Đóng thông báo"
                onClick={() => {
                  t.onClose?.();
                  dismiss(t.uid);
                }}
              >
                <i className="fal fa-times" />
              </button>
            )}
            {t.duration > 0 && (
              <i
                className="dp-toast-bar"
                style={{ animationDuration: `${t.duration}ms` }}
                onAnimationEnd={() => dismiss(t.uid)}
              />
            )}
          </div>
        ))}
      </div>
      <div id="dhp-toast" className={pillOpen ? 'show' : ''}>
        {pillMsg}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}
