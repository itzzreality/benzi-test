import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Loader2,
  MailCheck,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { AUTH_PANEL_IMAGE } from '../data/seed';
import type { ThemeMode, UserAccount, UserRole } from '../types/lms';
import {
  formatCountdownSeconds,
  isDisposableEmail,
  sanitizeOtpInput,
  validateOtpCodeFormat,
} from '../utils/otp';
import { normalizeEmail, normalizePhone, validateUserForm } from '../utils/validation';
import { PWAInstallButton } from './PWAControls';
import { BenzilLogo } from './UIPrimitives';

interface AuthPageProps {
  users: UserAccount[];
  theme: ThemeMode;
  onToggleTheme: () => void;
  onOpenCredits: () => void;
  onSignIn: (
    role: UserRole,
    input: { fullName: string; phone: string; email: string; verificationToken?: string },
  ) => {
    ok: boolean;
    error?: string;
  };
}

interface PendingOtpChallenge {
  challengeId: string;
  email: string;
  maskedEmail: string;
  fullName: string;
  phone: string;
  expiresAtMs: number;
  resendAvailableAtMs: number;
  deliveryMode: 'email' | 'preview';
  previewCode?: string;
}

export const AuthPage: React.FC<AuthPageProps> = ({
  users,
  theme,
  onToggleTheme,
  onOpenCredits,
  onSignIn,
}) => {
  const [activeTab, setActiveTab] = useState<'student' | 'admin'>('student');
  const [ownerMode, setOwnerMode] = useState(false);

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  // Hidden honeypot field left blank by real users; filled by spam bots
  const [websiteHoneypot, setWebsiteHoneypot] = useState('');

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [authError, setAuthError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  // Student-only email OTP step state
  const [otpChallenge, setOtpChallenge] = useState<PendingOtpChallenge | null>(null);
  const [otpCode, setOtpCode] = useState('');
  const [otpError, setOtpError] = useState<string | null>(null);
  const [isSendingOtp, setIsSendingOtp] = useState(false);
  const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const effectiveRole: UserRole = activeTab === 'admin' && ownerMode ? 'owner' : activeTab;
  const isStudentOtpStep = activeTab === 'student' && otpChallenge !== null;

  const adminCount = users.filter((u) => u.role === 'admin').length;
  const studentCount = users.filter((u) => u.role === 'student').length;

  useEffect(() => {
    if (!otpChallenge) return;
    setNowMs(Date.now());
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [otpChallenge]);

  const expiresInSeconds = otpChallenge
    ? Math.max(0, Math.ceil((otpChallenge.expiresAtMs - nowMs) / 1000))
    : 0;
  const resendInSeconds = otpChallenge
    ? Math.max(0, Math.ceil((otpChallenge.resendAvailableAtMs - nowMs) / 1000))
    : 0;

  const resetOtpFlow = () => {
    setOtpChallenge(null);
    setOtpCode('');
    setOtpError(null);
    setStatusNotice(null);
  };

  const handleTabSwitch = (nextTab: 'student' | 'admin') => {
    setActiveTab(nextTab);
    if (nextTab === 'student') {
      setOwnerMode(false);
    } else {
      resetOtpFlow();
    }
    setFieldErrors({});
    setAuthError(null);
    setStatusNotice(null);
  };

  const requestStudentOtp = async (isResend: boolean) => {
    setAuthError(null);
    setOtpError(null);
    setStatusNotice(null);

    const payload = {
      fullName: (isResend && otpChallenge ? otpChallenge.fullName : fullName).trim(),
      email: normalizeEmail(isResend && otpChallenge ? otpChallenge.email : email),
      phone: normalizePhone(isResend && otpChallenge ? otpChallenge.phone : phone),
      website: websiteHoneypot,
    };

    if (!isResend) {
      const errors = validateUserForm(payload);
      if (!errors.email && isDisposableEmail(payload.email)) {
        errors.email =
          'Disposable or temporary email addresses are not allowed. Use a permanent email address.';
      }
      setFieldErrors(errors);
      if (Object.keys(errors).length > 0) return;
    }

    setIsSendingOtp(true);
    try {
      const response = await fetch('/api/otp/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = (await response.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
        challengeId?: string;
        email?: string;
        maskedEmail?: string;
        expiresInSeconds?: number;
        resendAfterSeconds?: number;
        deliveryMode?: 'email' | 'preview';
        previewCode?: string;
      } | null;

      if (!response.ok || !data?.ok || !data.challengeId || !data.email) {
        const message =
          data?.error ?? 'Could not send a verification code right now. Please try again.';
        if (isResend) {
          setOtpError(message);
        } else {
          setAuthError(message);
        }
        return;
      }

      const currentMs = Date.now();
      setOtpChallenge({
        challengeId: data.challengeId,
        email: data.email,
        maskedEmail: data.maskedEmail ?? data.email,
        fullName: payload.fullName,
        phone: payload.phone,
        expiresAtMs: currentMs + (data.expiresInSeconds ?? 600) * 1000,
        resendAvailableAtMs: currentMs + (data.resendAfterSeconds ?? 60) * 1000,
        deliveryMode: data.deliveryMode === 'preview' ? 'preview' : 'email',
        previewCode: data.deliveryMode === 'preview' ? data.previewCode : undefined,
      });
      setNowMs(currentMs);
      setOtpCode('');
      setStatusNotice(
        isResend
          ? `A new verification code was sent to ${data.maskedEmail ?? data.email}.`
          : null,
      );
    } catch {
      const message =
        'Unable to reach the verification server. Check your connection and try again.';
      if (isResend) {
        setOtpError(message);
      } else {
        setAuthError(message);
      }
    } finally {
      setIsSendingOtp(false);
    }
  };

  const handleDetailsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setStatusNotice(null);

    if (effectiveRole === 'student') {
      await requestStudentOtp(false);
      return;
    }

    const errors = validateUserForm({ fullName, email, phone });
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    const result = onSignIn(effectiveRole, {
      fullName: fullName.trim(),
      email: normalizeEmail(email),
      phone: normalizePhone(phone),
    });

    if (!result.ok) {
      setAuthError(result.error ?? 'Unable to sign in with these details.');
    }
  };

  const handleVerifyOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpChallenge) return;
    setOtpError(null);
    setStatusNotice(null);

    if (expiresInSeconds <= 0) {
      setOtpError('This verification code has expired. Request a new code to continue.');
      return;
    }

    const cleanedCode = sanitizeOtpInput(otpCode);
    if (!validateOtpCodeFormat(cleanedCode)) {
      setOtpError('Enter the 6-digit verification code sent to your email.');
      return;
    }

    setIsVerifyingOtp(true);
    try {
      const response = await fetch('/api/otp/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          challengeId: otpChallenge.challengeId,
          email: otpChallenge.email,
          code: cleanedCode,
        }),
      });

      const data = (await response.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
        verificationToken?: string;
        email?: string;
        fullName?: string;
        phone?: string;
      } | null;

      if (!response.ok || !data?.ok || !data.verificationToken || !data.email) {
        setOtpError(data?.error ?? 'Verification failed. Please check the code and try again.');
        return;
      }

      const result = onSignIn('student', {
        fullName: data.fullName ?? otpChallenge.fullName,
        email: data.email,
        phone: data.phone ?? otpChallenge.phone,
        verificationToken: data.verificationToken,
      });

      if (!result.ok) {
        setOtpError(result.error ?? 'Unable to complete sign in. Please try again.');
      }
    } catch {
      setOtpError('Unable to verify your code right now. Check your connection and try again.');
    } finally {
      setIsVerifyingOtp(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F8F5] lg:grid lg:grid-cols-12 items-stretch">
      {/* Left Brand Panel */}
      <aside className="relative hidden lg:col-span-5 lg:flex lg:flex-col lg:justify-between overflow-hidden bg-forest-gradient p-10 text-white">
        <img
          src={AUTH_PANEL_IMAGE}
          alt="Modern university library atrium illuminated at dusk"
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover opacity-35 mix-blend-luminosity"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(170deg, rgba(4,33,25,0.92) 0%, rgba(6,53,41,0.78) 52%, rgba(16,104,63,0.88) 100%)',
          }}
        />

        <div className="relative z-10">
          <BenzilLogo variant="dark" onClick={onOpenCredits} className="h-14" />
        </div>

        <div className="relative z-10 max-w-md space-y-5">
          <h1 className="font-display text-3xl font-bold leading-tight tracking-tight text-white [text-wrap:balance]">
            Structured batches, subject folders, and calm testing.
          </h1>
          <p className="text-sm leading-relaxed text-emerald-100/90">
            Access permitted video lectures, study notes, subject-wise tests, and fullscreen proctored full exams from one installable workspace.
          </p>
          <div className="flex items-center gap-4 border-t border-white/15 pt-5 text-xs text-emerald-100/80 tabular-nums">
            <span>
              {studentCount} registered {studentCount === 1 ? 'student' : 'students'}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {adminCount} active {adminCount === 1 ? 'admin' : 'admins'}
            </span>
            <span aria-hidden="true">·</span>
            <span>Offline ready</span>
          </div>
        </div>
      </aside>

      {/* Right Sign-In Column */}
      <main className="flex min-h-screen flex-col justify-between px-5 py-8 sm:px-10 lg:col-span-7 lg:px-16 lg:py-12">
        <header className="flex items-center justify-between gap-4">
          <div className="lg:hidden">
            <BenzilLogo
              variant={theme === 'dark' ? 'dark' : 'light'}
              onClick={onOpenCredits}
              className="h-11"
            />
          </div>
          <div className="hidden lg:block" />
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-950/15 bg-white px-3 py-1.5 text-xs font-medium text-[#072019] transition hover:bg-emerald-50 whitespace-nowrap"
            >
              {theme === 'dark' ? (
                <>
                  <Sun className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Light</span>
                </>
              ) : (
                <>
                  <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Dark</span>
                </>
              )}
            </button>
            <PWAInstallButton variant="subtle" />
          </div>
        </header>

        <div className="mx-auto my-8 w-full max-w-md">
          <div className="mb-7">
            <h2 className="font-display text-2xl font-bold tracking-tight text-[#072019] sm:text-3xl">
              {isStudentOtpStep
                ? 'Verify your email'
                : effectiveRole === 'owner'
                  ? 'Owner access'
                  : effectiveRole === 'admin'
                    ? 'Admin sign in'
                    : 'Student sign in'}
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              {isStudentOtpStep
                ? `Enter the 6-digit one-time password sent to ${otpChallenge.maskedEmail}.`
                : effectiveRole === 'owner'
                  ? 'Sign in with the registered Owner name, mobile number, and email.'
                  : effectiveRole === 'admin'
                    ? 'Enter your authorized admin credentials to manage batches and assessments.'
                    : 'Enter your details and verify your email with a one-time password to stop spam.'}
            </p>
          </div>

          {/* Main Role Tabs: Student | Admin */}
          <div
            role="tablist"
            aria-label="Account type"
            className="mb-5 grid grid-cols-2 gap-1 rounded-lg bg-emerald-950/10 p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'student'}
              onClick={() => handleTabSwitch('student')}
              className={`rounded-md px-3 py-2 text-sm font-semibold transition whitespace-nowrap ${
                activeTab === 'student'
                  ? 'bg-white text-[#072019] shadow-sm'
                  : 'text-emerald-950/70 hover:text-[#072019]'
              }`}
            >
              Student
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'admin'}
              onClick={() => handleTabSwitch('admin')}
              className={`rounded-md px-3 py-2 text-sm font-semibold transition whitespace-nowrap ${
                activeTab === 'admin'
                  ? 'bg-white text-[#072019] shadow-sm'
                  : 'text-emerald-950/70 hover:text-[#072019]'
              }`}
            >
              Admin
            </button>
          </div>

          {/* Discreet Owner Mode Toggle inside Admin Section */}
          {activeTab === 'admin' && (
            <div className="mb-5 flex items-center justify-between border-b border-emerald-950/10 pb-3">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                {ownerMode ? 'Owner mode enabled' : 'Institute administrator login'}
              </span>
              <button
                type="button"
                onClick={() => {
                  setOwnerMode((prev) => !prev);
                  setAuthError(null);
                  setFieldErrors({});
                }}
                className="text-xs font-semibold text-emerald-800 hover:text-emerald-700 hover:underline whitespace-nowrap"
              >
                {ownerMode ? 'Switch to Admin' : 'Owner access'}
              </button>
            </div>
          )}

          {isStudentOtpStep ? (
            <form onSubmit={handleVerifyOtpSubmit} noValidate className="space-y-4">
              {otpChallenge.deliveryMode === 'preview' && otpChallenge.previewCode && (
                <div
                  role="note"
                  className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs leading-relaxed text-amber-950"
                >
                  <p className="font-semibold">Email preview mode</p>
                  <p className="mt-1">
                    No email provider is configured in server secrets yet. Configure{' '}
                    <span className="font-mono">RESEND_API_KEY</span> or SMTP settings to send live emails.
                    Test code:{' '}
                    <span
                      data-testid="otp-preview-code"
                      className="font-mono font-bold tracking-wider"
                    >
                      {otpChallenge.previewCode}
                    </span>
                  </p>
                </div>
              )}

              {statusNotice && (
                <div
                  role="status"
                  className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800"
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{statusNotice}</span>
                </div>
              )}

              <div>
                <label htmlFor="auth-otp-code" className="block text-sm font-medium text-slate-800">
                  One-time password
                </label>
                <input
                  id="auth-otp-code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  autoFocus
                  maxLength={6}
                  value={otpCode}
                  onChange={(e) => {
                    setOtpCode(sanitizeOtpInput(e.target.value));
                    if (otpError) setOtpError(null);
                  }}
                  placeholder="000000"
                  aria-describedby="otp-timer-note"
                  className={`mt-1.5 w-full rounded-lg border bg-white px-4 py-3 text-center font-mono text-2xl font-semibold tracking-[0.45em] tabular-nums text-slate-900 placeholder:tracking-[0.35em] placeholder:text-slate-400 transition focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/15 ${
                    otpError ? 'border-red-400' : 'border-slate-300'
                  }`}
                />
                <div
                  id="otp-timer-note"
                  className="mt-2 flex items-center justify-between gap-3 text-xs text-slate-500"
                >
                  <span className="tabular-nums">
                    {expiresInSeconds > 0
                      ? `Expires in ${formatCountdownSeconds(expiresInSeconds)}`
                      : 'Code expired'}
                  </span>
                  <button
                    type="button"
                    disabled={resendInSeconds > 0 || isSendingOtp}
                    onClick={() => void requestStudentOtp(true)}
                    className="inline-flex items-center gap-1 font-semibold text-emerald-800 transition hover:text-emerald-700 hover:underline disabled:cursor-not-allowed disabled:text-slate-400 disabled:no-underline whitespace-nowrap"
                  >
                    <RefreshCw
                      className={`h-3 w-3 ${isSendingOtp ? 'animate-spin' : ''}`}
                      aria-hidden="true"
                    />
                    {resendInSeconds > 0 ? `Resend in ${resendInSeconds}s` : 'Resend code'}
                  </button>
                </div>
              </div>

              {otpError && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800"
                >
                  {otpError}
                </div>
              )}

              <button
                type="submit"
                disabled={isVerifyingOtp || expiresInSeconds <= 0}
                className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-[#063529] to-emerald-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:from-[#04281f] hover:to-emerald-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isVerifyingOtp ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Verifying...</span>
                  </>
                ) : (
                  <>
                    <MailCheck className="h-4 w-4" aria-hidden="true" />
                    <span>Verify &amp; continue</span>
                  </>
                )}
              </button>

              <div className="pt-1 text-center">
                <button
                  type="button"
                  onClick={() => {
                    resetOtpFlow();
                    setAuthError(null);
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 transition hover:text-[#072019]"
                >
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Change email or details</span>
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={(e) => void handleDetailsSubmit(e)} noValidate className="space-y-4">
              {/* Offscreen honeypot to trap automated spam scripts */}
              <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
                <label htmlFor="auth-website">Leave this field empty</label>
                <input
                  id="auth-website"
                  name="website"
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={websiteHoneypot}
                  onChange={(e) => setWebsiteHoneypot(e.target.value)}
                />
              </div>

              <div>
                <label htmlFor="auth-fullname" className="block text-sm font-medium text-slate-800">
                  Full name
                </label>
                <input
                  id="auth-fullname"
                  type="text"
                  autoComplete="name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Enter your full name"
                  className={`mt-1.5 w-full rounded-lg border bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/15 ${
                    fieldErrors.fullName ? 'border-red-400' : 'border-slate-300'
                  }`}
                />
                {fieldErrors.fullName && (
                  <p className="mt-1 text-xs font-medium text-red-700">{fieldErrors.fullName}</p>
                )}
              </div>

              <div>
                <label htmlFor="auth-phone" className="block text-sm font-medium text-slate-800">
                  Mobile number
                </label>
                <input
                  id="auth-phone"
                  type="tel"
                  autoComplete="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Enter your mobile number"
                  className={`mt-1.5 w-full rounded-lg border bg-white px-3.5 py-2.5 text-sm font-mono tabular-nums text-slate-900 placeholder:text-slate-400 transition focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/15 ${
                    fieldErrors.phone ? 'border-red-400' : 'border-slate-300'
                  }`}
                />
                {fieldErrors.phone && (
                  <p className="mt-1 text-xs font-medium text-red-700">{fieldErrors.phone}</p>
                )}
              </div>

              <div>
                <label htmlFor="auth-email" className="block text-sm font-medium text-slate-800">
                  Email address
                </label>
                <input
                  id="auth-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Enter your email address"
                  className={`mt-1.5 w-full rounded-lg border bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/15 ${
                    fieldErrors.email ? 'border-red-400' : 'border-slate-300'
                  }`}
                />
                {fieldErrors.email && (
                  <p className="mt-1 text-xs font-medium text-red-700">{fieldErrors.email}</p>
                )}
              </div>

              {effectiveRole === 'student' && (
                <div className="flex items-start gap-2 rounded-lg border border-emerald-200/80 bg-emerald-50/60 px-3 py-2.5 text-xs leading-relaxed text-emerald-900">
                  <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700" aria-hidden="true" />
                  <span>
                    Email OTP verification is required for students to prevent spam accounts. Disposable email domains are blocked.
                  </span>
                </div>
              )}

              {authError && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800"
                >
                  {authError}
                </div>
              )}

              <button
                type="submit"
                disabled={isSendingOtp}
                className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-[#063529] to-emerald-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:from-[#04281f] hover:to-emerald-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isSendingOtp ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Sending code...</span>
                  </>
                ) : (
                  <>
                    <span>
                      {effectiveRole === 'owner'
                        ? 'Sign in as Owner'
                        : effectiveRole === 'admin'
                          ? 'Sign in as Admin'
                          : 'Send verification code'}
                    </span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </>
                )}
              </button>
            </form>
          )}

          <p className="mt-6 text-xs leading-relaxed text-slate-500">
            {isStudentOtpStep
              ? 'Check your spam or promotions folder if you do not see the email within a minute.'
              : effectiveRole === 'owner'
                ? 'Only configured Benzil Owner accounts can sign in here.'
                : effectiveRole === 'admin'
                  ? 'Admin accounts must first be added by the Owner under Manage Admins.'
                  : 'New students verify their email above; an Owner or Admin must then grant batch access.'}
          </p>
        </div>

        <footer className="text-center text-xs text-slate-500">
          Benzil Learning Platform · Data stored locally in your browser
        </footer>
      </main>
    </div>
  );
};
