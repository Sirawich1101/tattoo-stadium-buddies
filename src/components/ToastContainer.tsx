import React from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import { ToastMessage } from '../types';

interface ToastContainerProps {
  toasts: ToastMessage[];
}

export const ToastContainer: React.FC<ToastContainerProps> = React.memo(({ toasts }) => {
  if (toasts.length === 0) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      className="fixed top-[calc(4rem+env(safe-area-inset-top))] sm:top-auto sm:bottom-4 left-1/2 -translate-x-1/2 z-[90] w-[calc(100%-2rem)] max-w-md flex flex-col gap-2 pointer-events-none"
    >
      {toasts.map((toast) => {
        const styles = {
          success: 'bg-emerald-950 border-emerald-500/45 text-emerald-100',
          error: 'bg-rose-950 border-rose-500/50 text-rose-100',
          warning: 'bg-amber-950 border-amber-500/45 text-amber-100',
          info: 'bg-[#142038] border-slate-600 text-slate-100',
        }[toast.type];

        const Icon = {
          success: CheckCircle2,
          error: AlertCircle,
          warning: AlertTriangle,
          info: Info,
        }[toast.type];

        return (
          <div
            key={toast.id}
            className={`px-3.5 py-2.5 rounded-xl border shadow-xl flex items-center gap-2.5 text-xs sm:text-sm font-medium animate-fade-in motion-reduce:animate-none ${styles}`}
          >
            <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{toast.text}</span>
          </div>
        );
      })}
    </div>
  );
});

ToastContainer.displayName = 'ToastContainer';
