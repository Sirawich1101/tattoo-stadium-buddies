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
      className="fixed top-[calc(3.75rem+env(safe-area-inset-top))] left-1/2 -translate-x-1/2 z-[90] w-[calc(100%-2rem)] max-w-sm flex flex-col items-center gap-2 pointer-events-none"
    >
      {toasts.map((toast) => {
        const styles = {
          success: 'bg-emerald-950/95 text-emerald-100 ring-1 ring-emerald-400/30',
          error: 'bg-rose-950/95 text-rose-100 ring-1 ring-rose-400/35',
          warning: 'bg-amber-950/95 text-amber-100 ring-1 ring-amber-400/30',
          info: 'bg-[#1B2A47]/95 text-slate-100 ring-1 ring-white/10',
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
            className={`px-4 py-2.5 rounded-full shadow-xl flex items-center gap-2 text-xs sm:text-sm font-medium animate-fade-in motion-reduce:animate-none max-w-full ${styles}`}
          >
            <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="leading-snug">{toast.text}</span>
          </div>
        );
      })}
    </div>
  );
});

ToastContainer.displayName = 'ToastContainer';
