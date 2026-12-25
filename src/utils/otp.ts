export const OTP_CONSTANTS = {
  CODE_LENGTH: 6,
  TTL_SECONDS: 600,
  RESEND_COOLDOWN_SECONDS: 60,
  MAX_VERIFY_ATTEMPTS: 5,
  MAX_SENDS_PER_EMAIL_PER_HOUR: 5,
  MAX_SENDS_PER_IP_PER_WINDOW: 10,
  IP_WINDOW_SECONDS: 900,
  TOKEN_TTL_SECONDS: 300,
} as const;

/**
 * Curated list of common disposable / temporary email domains blocked during
 * student OTP verification to curb spam registrations.
 */
export const DISPOSABLE_EMAIL_DOMAINS: ReadonlySet<string> = new Set([
  '10minutemail.com',
  '10minutemail.net',
  'anonymbox.com',
  'burnermail.io',
  'crazymailing.com',
  'dispostable.com',
  'dropmail.me',
  'emailondeck.com',
  'fakeinbox.com',
  'getairmail.com',
  'getnada.com',
  'guerrillamail.biz',
  'guerrillamail.com',
  'guerrillamail.de',
  'guerrillamail.info',
  'guerrillamail.net',
  'guerrillamail.org',
  'harakirimail.com',
  'inboxbear.com',
  'mailcatch.com',
  'maildrop.cc',
  'mailinator.com',
  'mailinator.net',
  'mailnesia.com',
  'mintemail.com',
  'mohmal.com',
  'mytemp.email',
  'nada.email',
  'sharklasers.com',
  'spamgourmet.com',
  'temp-mail.io',
  'temp-mail.org',
  'tempail.com',
  'tempinbox.com',
  'tempmail.com',
  'tempmail.net',
  'tempmailo.com',
  'throwaway.email',
  'throwawaymail.com',
  'tmail.ws',
  'tmpmail.net',
  'tmpmail.org',
  'trashmail.com',
  'trashmail.de',
  'trashmail.net',
  'wegwerfmail.de',
  'yopmail.com',
  'yopmail.fr',
  'yopmail.net',
]);

export function extractEmailDomain(email: string): string {
  const normalized = email.trim().toLowerCase();
  const atIndex = normalized.lastIndexOf('@');
  if (atIndex === -1 || atIndex === normalized.length - 1) return '';
  return normalized.slice(atIndex + 1);
}

/**
 * Returns true if the email uses a known disposable domain or any subdomain of one.
 */
export function isDisposableEmail(email: string): boolean {
  const domain = extractEmailDomain(email);
  if (!domain) return false;
  if (DISPOSABLE_EMAIL_DOMAINS.has(domain)) return true;

  const parts = domain.split('.');
  for (let i = 1; i < parts.length - 1; i += 1) {
    const parent = parts.slice(i).join('.');
    if (DISPOSABLE_EMAIL_DOMAINS.has(parent)) {
      return true;
    }
  }
  return false;
}

export function sanitizeOtpInput(raw: string): string {
  return raw.replace(/[^\d]/g, '').slice(0, OTP_CONSTANTS.CODE_LENGTH);
}

export function validateOtpCodeFormat(code: string): boolean {
  const cleaned = code.trim();
  return /^\d{6}$/.test(cleaned);
}

export function maskEmailAddress(email: string): string {
  const normalized = email.trim().toLowerCase();
  const atIndex = normalized.indexOf('@');
  if (atIndex <= 0) return normalized;
  const local = normalized.slice(0, atIndex);
  const domain = normalized.slice(atIndex + 1);
  if (local.length <= 2) {
    return `${local[0] ?? '*'}***@${domain}`;
  }
  return `${local.slice(0, 2)}${'*'.repeat(Math.min(4, local.length - 2))}@${domain}`;
}

export function formatCountdownSeconds(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(clamped / 60);
  const seconds = clamped % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function validateStudentOtpRequest(input: {
  fullName: string;
  email: string;
  phone: string;
  website?: string;
}): { ok: true; fullName: string; email: string; phone: string } | { ok: false; error: string } {
  if (typeof input.website === 'string' && input.website.trim().length > 0) {
    return { ok: false, error: 'Verification request could not be processed.' };
  }

  const fullName = typeof input.fullName === 'string' ? input.fullName.trim() : '';
  const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
  const phone = typeof input.phone === 'string' ? input.phone.replace(/[^\d+]/g, '').trim() : '';

  if (fullName.length < 2 || fullName.length > 100) {
    return { ok: false, error: 'Enter a valid full name (2–100 characters).' };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    return { ok: false, error: 'Enter a valid email address.' };
  }
  if (isDisposableEmail(email)) {
    return {
      ok: false,
      error: 'Disposable or temporary email addresses are not allowed. Use a permanent email address.',
    };
  }
  const digits = phone.replace(/[^\d]/g, '');
  if (digits.length < 7 || digits.length > 15) {
    return { ok: false, error: 'Enter a valid mobile number (7–15 digits).' };
  }

  return { ok: true, fullName, email, phone };
}
