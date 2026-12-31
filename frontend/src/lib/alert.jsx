import React, { createContext, useCallback, useContext, useState } from 'react';

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toast, setToast] = useState(null);

  const showToast = useCallback((message, type = 'ok') => {
    setToast({ message, type, id: Date.now() });
    window.clearTimeout(window.__akToastTimer);
    window.__akToastTimer = window.setTimeout(() => {
      setToast(null);
    }, 3400);
  }, []);

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      {toast && (
        <div className="fixed bottom-4 right-4 z-[70] bg-ink text-white border border-borderDark px-4 py-3 text-xs font-mono flex items-center gap-2.5 max-w-md shadow-lg">
          <span
            className={`w-2 h-2 shrink-0 ${
              toast.type === 'err'
                ? 'bg-crimson'
                : toast.type === 'warn'
                ? 'bg-amber-400'
                : 'bg-emerald-400'
            }`}
          />
          <span>{toast.message}</span>
        </div>
      )}
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    return { showToast: () => {} };
  }
  return ctx;
}
