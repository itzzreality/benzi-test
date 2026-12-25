import React, { useState } from 'react';
import { ImagePlus, Info, Moon, Plus, Sun, Trash2, Upload } from 'lucide-react';
import type { CoverThemeOption, ThemeMode, UserAccount } from '../types/lms';
import { BenzilLogo } from './UIPrimitives';

interface SettingsViewProps {
  user: UserAccount;
  theme: ThemeMode;
  onChangeTheme: (mode: ThemeMode) => void;
  coverThemes: CoverThemeOption[];
  onAddCoverTheme: (input: { label: string; url: string }) => { ok: boolean; error?: string };
  onDeleteCoverTheme: (themeId: string) => void;
  onOpenCredits: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  user,
  theme,
  onChangeTheme,
  coverThemes,
  onAddCoverTheme,
  onDeleteCoverTheme,
  onOpenCredits,
}) => {
  const isStaff = user.role !== 'student';
  const [themeLabel, setThemeLabel] = useState('');
  const [themeUrl, setThemeUrl] = useState('');
  const [themeError, setThemeError] = useState<string | null>(null);

  const handleImageFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    setThemeError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setThemeError('Please select a valid image file.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setThemeUrl(reader.result);
        if (!themeLabel.trim()) {
          setThemeLabel(file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '));
        }
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveTheme = (e: React.FormEvent) => {
    e.preventDefault();
    setThemeError(null);
    const res = onAddCoverTheme({ label: themeLabel.trim(), url: themeUrl.trim() });
    if (!res.ok) {
      setThemeError(res.error ?? 'Could not save cover theme.');
      return;
    }
    setThemeLabel('');
    setThemeUrl('');
  };

  return (
    <div className="space-y-6">
      {/* Appearance / Theme Toggle */}
      <section className="rounded-xl border border-emerald-950/10 bg-white p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-base font-bold text-[#072019]">Appearance &amp; Theme</h2>
            <p className="mt-1 text-xs text-slate-500">
              Switch between light and dark themes. The Benzil logo updates automatically for each theme.
            </p>
          </div>

          <div
            role="group"
            aria-label="Theme mode"
            className="inline-flex w-full gap-1 rounded-lg bg-emerald-950/10 p-1 sm:w-fit"
          >
            <button
              type="button"
              onClick={() => onChangeTheme('light')}
              aria-pressed={theme === 'light'}
              className={`inline-flex flex-1 items-center justify-center gap-2 rounded-md px-4 py-2 text-xs font-semibold transition sm:flex-initial ${
                theme === 'light'
                  ? 'border border-emerald-950/10 bg-white text-[#072019] shadow-sm'
                  : 'text-emerald-950/70 hover:text-[#072019]'
              }`}
            >
              <Sun className="h-4 w-4" aria-hidden="true" />
              Light
            </button>
            <button
              type="button"
              onClick={() => onChangeTheme('dark')}
              aria-pressed={theme === 'dark'}
              className={`inline-flex flex-1 items-center justify-center gap-2 rounded-md px-4 py-2 text-xs font-semibold transition sm:flex-initial ${
                theme === 'dark'
                  ? 'border border-emerald-300/30 bg-[#063529] text-white shadow-sm'
                  : 'text-emerald-950/70 hover:text-[#072019]'
              }`}
            >
              <Moon className="h-4 w-4" aria-hidden="true" />
              Dark
            </button>
          </div>
        </div>

        {/* Live Logo Preview for Both Themes */}
        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <button
            type="button"
            data-preview="light"
            onClick={() => onChangeTheme('light')}
            className={`light-theme-preview flex flex-col items-center justify-center gap-3 rounded-xl border p-6 transition ${
              theme === 'light'
                ? 'border-emerald-700 ring-2 ring-emerald-700/20'
                : 'border-emerald-300/25 opacity-95 hover:opacity-100'
            }`}
          >
            <BenzilLogo variant="light" className="h-12" />
            <span className="light-theme-preview-label text-xs font-semibold">
              Light theme {theme === 'light' ? '(Active)' : ''}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onChangeTheme('dark')}
            className={`flex flex-col items-center justify-center gap-3 rounded-xl border p-6 transition ${
              theme === 'dark'
                ? 'border-emerald-400 bg-[#041913] ring-2 ring-emerald-400/25'
                : 'border-slate-200 bg-[#062B22] opacity-85 hover:opacity-100'
            }`}
          >
            <BenzilLogo variant="dark" className="h-12" />
            <span className="text-xs font-semibold text-emerald-50">
              Dark theme {theme === 'dark' ? '(Active)' : ''}
            </span>
          </button>
        </div>
      </section>

      {/* Permanent Batch Cover Themes (Admin / Owner only) */}
      {isStaff && (
        <section className="rounded-xl border border-emerald-950/10 bg-white p-6">
          <h2 className="font-display text-base font-bold text-[#072019]">
            Permanent Batch Cover Themes
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Themes added here are saved permanently and appear in the Cover theme dropdown whenever creating any batch.
          </p>

          <form onSubmit={handleSaveTheme} className="mt-5 rounded-xl border border-emerald-950/10 bg-emerald-50/40 p-4 space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="settings-theme-label" className="block text-xs font-semibold text-slate-700">
                  Theme name
                </label>
                <input
                  id="settings-theme-label"
                  type="text"
                  value={themeLabel}
                  onChange={(e) => setThemeLabel(e.target.value)}
                  placeholder="e.g. Chemistry Lab"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/15"
                />
              </div>
              <div>
                <label htmlFor="settings-theme-url" className="block text-xs font-semibold text-slate-700">
                  Image URL or upload below
                </label>
                <input
                  id="settings-theme-url"
                  type="url"
                  value={themeUrl}
                  onChange={(e) => setThemeUrl(e.target.value)}
                  placeholder="https://example.com/cover.jpg"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/15"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-emerald-50">
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                Upload image
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageFile}
                  className="sr-only"
                />
              </label>

              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#063529] to-emerald-700 px-4 py-2 text-xs font-semibold text-white transition hover:from-[#04281f] hover:to-emerald-600"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Save permanent theme
              </button>
            </div>

            {themeUrl && (
              <div className="overflow-hidden rounded-lg border border-emerald-950/10 bg-[#062B22]">
                <img
                  src={themeUrl}
                  alt="New theme preview"
                  className="h-28 w-full object-cover"
                  onError={() => setThemeError('Could not load preview image. Check the URL or upload a file.')}
                />
              </div>
            )}

            {themeError && <p className="text-xs font-medium text-red-700">{themeError}</p>}
          </form>

          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
            {coverThemes.map((t) => (
              <div
                key={t.id}
                className="overflow-hidden rounded-xl border border-emerald-950/10 bg-white"
              >
                <div className="relative h-24 w-full bg-[#062B22]">
                  <img
                    src={t.url}
                    alt={t.label}
                    className="h-full w-full object-cover"
                  />
                  {!t.url && (
                    <div className="flex h-full items-center justify-center text-emerald-200/50">
                      <ImagePlus className="h-6 w-6" />
                    </div>
                  )}
                </div>
                <div className="flex items-center justify-between gap-2 px-3 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-[#072019]">{t.label}</p>
                    <p className="text-[11px] text-slate-500">
                      {t.isCustom ? 'Custom · Permanent' : 'Built-in'}
                    </p>
                  </div>
                  {t.isCustom && (
                    <button
                      type="button"
                      onClick={() => onDeleteCoverTheme(t.id)}
                      aria-label={`Remove theme ${t.label}`}
                      className="rounded-md p-1.5 text-red-700 transition hover:bg-red-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Account & Credits */}
      <section className="rounded-xl border border-emerald-950/10 bg-white p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-base font-bold text-[#072019]">Account &amp; About</h2>
            <p className="mt-1 text-xs text-slate-600">
              Signed in as <span className="font-semibold text-[#072019]">{user.fullName}</span> · {user.email} · {user.phone}
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenCredits}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-[#072019] transition hover:bg-emerald-50 whitespace-nowrap"
          >
            <Info className="h-3.5 w-3.5" aria-hidden="true" />
            About Benzil &amp; JStudio
          </button>
        </div>
      </section>
    </div>
  );
};
