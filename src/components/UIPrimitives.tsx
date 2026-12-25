import React from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';
import { BENZIL_ICON_IMAGE, BENZIL_LOGO_DARK, BENZIL_LOGO_LIGHT } from '../data/seed';

export interface ToastMessage {
  id: string;
  kind: 'success' | 'error' | 'info';
  message: string;
}

interface ToastContainerProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export const ToastContainer: React.FC<ToastContainerProps> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-label="Notifications"
      className="fixed top-3 left-1/2 -translate-x-1/2 z-[60] flex w-full max-w-sm flex-col gap-1.5 px-4 sm:px-0 pointer-events-none"
    >
      {toasts.map((toast) => {
        const tone =
          toast.kind === 'success'
            ? 'border-emerald-200 bg-white text-slate-900'
            : toast.kind === 'error'
              ? 'border-red-200 bg-white text-slate-900'
              : 'border-emerald-200/80 bg-white text-slate-900';

        const Icon =
          toast.kind === 'success'
            ? CheckCircle2
            : toast.kind === 'error'
              ? AlertCircle
              : Info;

        const iconColor =
          toast.kind === 'success'
            ? 'text-emerald-700'
            : toast.kind === 'error'
              ? 'text-red-700'
              : 'text-emerald-600';

        return (
          <div
            key={toast.id}
            role="status"
            className={`pointer-events-auto flex items-start gap-3 rounded-lg border px-4 py-3 text-sm shadow-sm ${tone}`}
          >
            <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${iconColor}`} aria-hidden="true" />
            <p className="flex-1 leading-snug text-slate-800">{toast.message}</p>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="Dismiss notification"
              className="rounded p-0.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};

export const BenzilMark: React.FC<{ className?: string }> = ({ className = 'h-8 w-8' }) => (
  <img
    src={BENZIL_ICON_IMAGE}
    alt="Benzil icon"
    className={`rounded-lg object-contain ${className}`}
  />
);

interface BenzilLogoProps {
  className?: string;
  variant?: 'light' | 'dark';
  onClick?: () => void;
}

export const BenzilLogo: React.FC<BenzilLogoProps> = ({
  className = 'h-11',
  variant = 'light',
  onClick,
}) => {
  const src = variant === 'dark' ? BENZIL_LOGO_DARK : BENZIL_LOGO_LIGHT;
  const img = (
    <img
      src={src}
      alt="Benzil — The Learning App"
      className={`w-auto max-w-full select-none object-contain ${className}`}
    />
  );

  if (!onClick) {
    return img;
  }

  return (
    <button
      type="button"
      onClick={onClick}
      title="About Benzil & JStudio"
      aria-label="Benzil — The Learning App. Open credits and about page."
      className="inline-flex cursor-pointer items-center rounded-lg transition hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400"
    >
      {img}
    </button>
  );
};

export const ConfirmModal: React.FC<{
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}> = ({ open, title, description, confirmLabel, destructive = false, onConfirm, onCancel }) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#041E17]/65 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
    >
      <div className="w-full max-w-md rounded-xl border border-emerald-900/10 bg-white p-6">
        <h3 id="confirm-modal-title" className="text-base font-semibold text-slate-900">
          {title}
        </h3>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">{description}</p>
        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`rounded-lg px-4 py-2 text-sm font-medium text-white transition ${
              destructive ? 'bg-red-600 hover:bg-red-700' : 'bg-emerald-700 hover:bg-emerald-600'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
