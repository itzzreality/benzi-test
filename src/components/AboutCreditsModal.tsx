import React, { useEffect } from 'react';
import { ArrowLeft } from 'lucide-react';
import type { ThemeMode } from '../types/lms';
import { BenzilLogo } from './UIPrimitives';

interface AboutCreditsModalProps {
  open: boolean;
  theme: ThemeMode;
  onClose: () => void;
}

export const AboutCreditsModal: React.FC<AboutCreditsModalProps> = ({
  open,
  theme,
  onClose,
}) => {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="credits-page-title"
      data-testid="credits-page"
      className="fixed inset-0 z-[70] flex min-h-screen flex-col items-center justify-center bg-[#F4F8F5] px-6 py-12 text-center transition-colors dark:bg-[#041913]"
    >
      <div className="w-full max-w-xl rounded-2xl border border-emerald-950/10 bg-white px-8 py-12 shadow-sm dark:border-emerald-300/15 dark:bg-[#08261d]">
        <div className="flex justify-center">
          <BenzilLogo
            variant={theme === 'dark' ? 'dark' : 'light'}
            className="h-16 sm:h-20"
          />
        </div>

        <h1
          id="credits-page-title"
          className="mt-8 font-display text-2xl font-bold leading-snug tracking-tight text-[#072019] sm:text-3xl dark:text-white [text-wrap:balance]"
        >
          Engineered by Izan Ahammed KP on behalf of Benzil and JStudio
        </h1>

        <p className="mt-4 text-sm font-medium leading-relaxed text-slate-600 sm:text-base dark:text-emerald-100/80">
          Copyright © 2026 JStudio by Izan Ahamed &amp; Benzil. All rights reserved.
        </p>

        <div className="mt-10 flex justify-center">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-[#063529] to-emerald-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:from-[#04281f] hover:to-emerald-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to app
          </button>
        </div>
      </div>
    </div>
  );
};
