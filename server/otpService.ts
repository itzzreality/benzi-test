import crypto from 'node:crypto';
import nodemailer from 'nodemailer';
import {
  OTP_CONSTANTS,
  escapeHtml,
  maskEmailAddress,
  validateOtpCodeFormat,
  validateStudentOtpRequest,
} from '../src/utils/otp.ts';

export type OtpDeliveryProvider = 'resend' | 'smtp' | 'preview' | 'unconfigured';

interface OtpChallengeRecord {
  id: string;
  email: string;
  fullName: string;
  phone: string;
  codeHash: string;
  createdAtMs: number;
  expiresAtMs: number;
  attempts: number;
  maxAttempts: number;
}

export interface OtpStoreOptions {
  secret?: string;
  now?: () => number;
  generateCode?: () => string;
  ttlSeconds?: number;
  resendCooldownSeconds?: number;
  maxVerifyAttempts?: number;
  maxSendsPerEmailPerHour?: number;
  maxSendsPerIpPerWindow?: number;
  ipWindowSeconds?: number;
  tokenTtlSeconds?: number;
  maxChallenges?: number;
}

export interface IssueOtpResult {
  ok: true;
  challengeId: string;
  code: string;
  email: string;
  maskedEmail: string;
  fullName: string;
  phone: string;
  expiresAtMs: number;
  expiresInSeconds: number;
  resendAfterSeconds: number;
}

export interface IssueOtpFailure {
  ok: false;
  status: number;
  error: string;
  retryAfterSeconds?: number;
}

export interface VerifyOtpResult {
  ok: true;
  verificationToken: string;
  email: string;
  fullName: string;
  phone: string;
}

export interface VerifyOtpFailure {
  ok: false;
  status: number;
  error: string;
  remainingAttempts?: number;
}

function hashOtpCode(secret: string, challengeId: string, email: string, code: string): string {
  return crypto
    .createHmac('sha256', secret)
    .update(`${challengeId}:${email}:${code}`)
    .digest('hex');
}

function safeEqualHex(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'hex');
  const bufB = Buffer.from(b, 'hex');
  if (bufA.length !== bufB.length || bufA.length === 0) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function signVerificationToken(
  secret: string,
  payload: { email: string; fullName: string; phone: string; expMs: number; jti: string },
): string {
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(`otp_verified:${body}`).digest('base64url');
  return `${body}.${sig}`;
}

export function createOtpStore(options: OtpStoreOptions = {}) {
  const secret = options.secret || crypto.randomBytes(32).toString('hex');
  const now = options.now ?? (() => Date.now());
  const generateCode =
    options.generateCode ?? (() => crypto.randomInt(0, 1_000_000).toString().padStart(OTP_CONSTANTS.CODE_LENGTH, '0'));

  const ttlMs = (options.ttlSeconds ?? OTP_CONSTANTS.TTL_SECONDS) * 1000;
  const resendCooldownMs = (options.resendCooldownSeconds ?? OTP_CONSTANTS.RESEND_COOLDOWN_SECONDS) * 1000;
  const maxAttempts = options.maxVerifyAttempts ?? OTP_CONSTANTS.MAX_VERIFY_ATTEMPTS;
  const maxSendsPerEmailPerHour = options.maxSendsPerEmailPerHour ?? OTP_CONSTANTS.MAX_SENDS_PER_EMAIL_PER_HOUR;
  const maxSendsPerIpPerWindow = options.maxSendsPerIpPerWindow ?? OTP_CONSTANTS.MAX_SENDS_PER_IP_PER_WINDOW;
  const ipWindowMs = (options.ipWindowSeconds ?? OTP_CONSTANTS.IP_WINDOW_SECONDS) * 1000;
  const tokenTtlMs = (options.tokenTtlSeconds ?? OTP_CONSTANTS.TOKEN_TTL_SECONDS) * 1000;
  const maxChallenges = options.maxChallenges ?? 5000;

  const challengesById = new Map<string, OtpChallengeRecord>();
  const activeChallengeByEmail = new Map<string, string>();
  const emailSendHistory = new Map<string, number[]>();
  const ipSendHistory = new Map<string, number[]>();
  const lastSendByEmail = new Map<string, number>();

  function pruneExpired(currentMs: number): void {
    for (const [id, record] of challengesById.entries()) {
      if (record.expiresAtMs <= currentMs) {
        challengesById.delete(id);
        if (activeChallengeByEmail.get(record.email) === id) {
          activeChallengeByEmail.delete(record.email);
        }
      }
    }

    const hourCutoff = currentMs - 3600_000;
    for (const [email, timestamps] of emailSendHistory.entries()) {
      const kept = timestamps.filter((t) => t > hourCutoff);
      if (kept.length === 0) {
        emailSendHistory.delete(email);
      } else {
        emailSendHistory.set(email, kept);
      }
    }

    const ipCutoff = currentMs - ipWindowMs;
    for (const [ip, timestamps] of ipSendHistory.entries()) {
      const kept = timestamps.filter((t) => t > ipCutoff);
      if (kept.length === 0) {
        ipSendHistory.delete(ip);
      } else {
        ipSendHistory.set(ip, kept);
      }
    }

    for (const [email, sentAt] of lastSendByEmail.entries()) {
      if (sentAt + resendCooldownMs <= currentMs) {
        lastSendByEmail.delete(email);
      }
    }
  }

  function issueChallenge(
    input: { fullName: string; email: string; phone: string; website?: string },
    clientIp: string,
  ): IssueOtpResult | IssueOtpFailure {
    const validated = validateStudentOtpRequest(input);
    if (!validated.ok) {
      return { ok: false, status: 400, error: validated.error };
    }

    const currentMs = now();
    pruneExpired(currentMs);

    const ipKey = (clientIp || 'unknown').trim().slice(0, 64);
    const ipHistory = (ipSendHistory.get(ipKey) ?? []).filter((t) => t > currentMs - ipWindowMs);
    if (ipHistory.length >= maxSendsPerIpPerWindow) {
      const oldest = ipHistory[0];
      const retryAfterSeconds = Math.max(1, Math.ceil((oldest + ipWindowMs - currentMs) / 1000));
      return {
        ok: false,
        status: 429,
        error: `Too many verification requests from this network. Please wait ${retryAfterSeconds}s and try again.`,
        retryAfterSeconds,
      };
    }

    const lastSent = lastSendByEmail.get(validated.email);
    if (lastSent && currentMs - lastSent < resendCooldownMs) {
      const retryAfterSeconds = Math.max(1, Math.ceil((lastSent + resendCooldownMs - currentMs) / 1000));
      return {
        ok: false,
        status: 429,
        error: `Please wait ${retryAfterSeconds}s before requesting another code.`,
        retryAfterSeconds,
      };
    }

    const emailHistory = (emailSendHistory.get(validated.email) ?? []).filter((t) => t > currentMs - 3600_000);
    if (emailHistory.length >= maxSendsPerEmailPerHour) {
      const oldest = emailHistory[0];
      const retryAfterSeconds = Math.max(1, Math.ceil((oldest + 3600_000 - currentMs) / 1000));
      return {
        ok: false,
        status: 429,
        error: 'Hourly verification code limit reached for this email. Please try again later.',
        retryAfterSeconds,
      };
    }

    if (challengesById.size >= maxChallenges) {
      const oldestKey = challengesById.keys().next().value;
      if (oldestKey) {
        const oldRec = challengesById.get(oldestKey);
        challengesById.delete(oldestKey);
        if (oldRec && activeChallengeByEmail.get(oldRec.email) === oldestKey) {
          activeChallengeByEmail.delete(oldRec.email);
        }
      }
    }

    // Invalidate any previous active challenge for this email so only the newest code works
    const previousId = activeChallengeByEmail.get(validated.email);
    if (previousId) {
      challengesById.delete(previousId);
    }

    const id = crypto.randomBytes(16).toString('hex');
    const code = generateCode();
    const record: OtpChallengeRecord = {
      id,
      email: validated.email,
      fullName: validated.fullName,
      phone: validated.phone,
      codeHash: hashOtpCode(secret, id, validated.email, code),
      createdAtMs: currentMs,
      expiresAtMs: currentMs + ttlMs,
      attempts: 0,
      maxAttempts,
    };

    challengesById.set(id, record);
    activeChallengeByEmail.set(validated.email, id);
    lastSendByEmail.set(validated.email, currentMs);
    emailSendHistory.set(validated.email, [...emailHistory, currentMs]);
    ipSendHistory.set(ipKey, [...ipHistory, currentMs]);

    return {
      ok: true,
      challengeId: id,
      code,
      email: validated.email,
      maskedEmail: maskEmailAddress(validated.email),
      fullName: validated.fullName,
      phone: validated.phone,
      expiresAtMs: record.expiresAtMs,
      expiresInSeconds: Math.floor(ttlMs / 1000),
      resendAfterSeconds: Math.floor(resendCooldownMs / 1000),
    };
  }

  /**
   * Releases a newly issued challenge and rate-limit slot if outbound email delivery failed,
   * so legitimate users are not locked out by a provider outage.
   */
  function rollbackIssuedChallenge(challengeId: string, email: string, clientIp: string): void {
    challengesById.delete(challengeId);
    if (activeChallengeByEmail.get(email) === challengeId) {
      activeChallengeByEmail.delete(email);
    }
    lastSendByEmail.delete(email);

    const eHist = emailSendHistory.get(email);
    if (eHist && eHist.length > 0) {
      const next = eHist.slice(0, -1);
      if (next.length === 0) emailSendHistory.delete(email);
      else emailSendHistory.set(email, next);
    }

    const ipKey = (clientIp || 'unknown').trim().slice(0, 64);
    const iHist = ipSendHistory.get(ipKey);
    if (iHist && iHist.length > 0) {
      const next = iHist.slice(0, -1);
      if (next.length === 0) ipSendHistory.delete(ipKey);
      else ipSendHistory.set(ipKey, next);
    }
  }

  function verifyChallenge(input: {
    challengeId: string;
    email: string;
    code: string;
  }): VerifyOtpResult | VerifyOtpFailure {
    const currentMs = now();
    pruneExpired(currentMs);

    const challengeId = typeof input.challengeId === 'string' ? input.challengeId.trim() : '';
    const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
    const code = typeof input.code === 'string' ? input.code.trim() : '';

    if (!challengeId || !email) {
      return { ok: false, status: 400, error: 'Missing verification session. Request a new code.' };
    }
    if (!validateOtpCodeFormat(code)) {
      return { ok: false, status: 400, error: 'Enter the 6-digit verification code from your email.' };
    }

    const record = challengesById.get(challengeId);
    if (!record || record.email !== email) {
      return {
        ok: false,
        status: 400,
        error: 'This verification code has expired or is no longer valid. Request a new code.',
      };
    }

    if (record.expiresAtMs <= currentMs) {
      challengesById.delete(challengeId);
      if (activeChallengeByEmail.get(record.email) === challengeId) {
        activeChallengeByEmail.delete(record.email);
      }
      return {
        ok: false,
        status: 400,
        error: 'This verification code has expired. Request a new code to continue.',
      };
    }

    const expectedHash = hashOtpCode(secret, record.id, record.email, code);
    if (!safeEqualHex(record.codeHash, expectedHash)) {
      record.attempts += 1;
      const remainingAttempts = Math.max(0, record.maxAttempts - record.attempts);
      if (remainingAttempts <= 0) {
        challengesById.delete(challengeId);
        if (activeChallengeByEmail.get(record.email) === challengeId) {
          activeChallengeByEmail.delete(record.email);
        }
        return {
          ok: false,
          status: 429,
          error: 'Too many incorrect attempts. Please request a new verification code.',
          remainingAttempts: 0,
        };
      }
      return {
        ok: false,
        status: 400,
        error: `Incorrect code. ${remainingAttempts} ${remainingAttempts === 1 ? 'attempt' : 'attempts'} remaining.`,
        remainingAttempts,
      };
    }

    // Consume immediately (single-use)
    challengesById.delete(challengeId);
    if (activeChallengeByEmail.get(record.email) === challengeId) {
      activeChallengeByEmail.delete(record.email);
    }

    const verificationToken = signVerificationToken(secret, {
      email: record.email,
      fullName: record.fullName,
      phone: record.phone,
      expMs: currentMs + tokenTtlMs,
      jti: crypto.randomBytes(12).toString('hex'),
    });

    return {
      ok: true,
      verificationToken,
      email: record.email,
      fullName: record.fullName,
      phone: record.phone,
    };
  }

  function verifySignedToken(token: string): { valid: boolean; email?: string; fullName?: string; phone?: string } {
    if (!token || typeof token !== 'string') return { valid: false };
    const parts = token.split('.');
    if (parts.length !== 2) return { valid: false };
    const [body, sig] = parts;
    const expectedSig = crypto
      .createHmac('sha256', secret)
      .update(`otp_verified:${body}`)
      .digest('base64url');

    const bufSig = Buffer.from(sig, 'utf8');
    const bufExp = Buffer.from(expectedSig, 'utf8');
    if (bufSig.length !== bufExp.length || !crypto.timingSafeEqual(bufSig, bufExp)) {
      return { valid: false };
    }

    try {
      const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as {
        email?: string;
        fullName?: string;
        phone?: string;
        expMs?: number;
      };
      if (!parsed.email || typeof parsed.expMs !== 'number' || parsed.expMs <= now()) {
        return { valid: false };
      }
      return { valid: true, email: parsed.email, fullName: parsed.fullName, phone: parsed.phone };
    } catch {
      return { valid: false };
    }
  }

  return {
    issueChallenge,
    rollbackIssuedChallenge,
    verifyChallenge,
    verifySignedToken,
  };
}

export function getEmailProviderStatus(): {
  provider: OtpDeliveryProvider;
  emailConfigured: boolean;
} {
  if (process.env.RESEND_API_KEY?.trim() && process.env.OTP_FROM_EMAIL?.trim()) {
    return { provider: 'resend', emailConfigured: true };
  }
  if (
    process.env.SMTP_HOST?.trim() &&
    process.env.SMTP_USER?.trim() &&
    process.env.SMTP_PASS?.trim()
  ) {
    return { provider: 'smtp', emailConfigured: true };
  }
  if (process.env.NODE_ENV !== 'production' || process.env.ALLOW_DEV_OTP_PREVIEW === 'true') {
    return { provider: 'preview', emailConfigured: false };
  }
  return { provider: 'unconfigured', emailConfigured: false };
}

function buildOtpEmailContent(fullName: string, code: string, expiresInMinutes: number) {
  const safeName = escapeHtml(fullName);
  const safeCode = escapeHtml(code);
  const subject = `Your Benzil verification code: ${code}`;
  const text = [
    `Hello ${fullName},`,
    '',
    `Your one-time verification code for Benzil Student Sign In is: ${code}`,
    '',
    `This code expires in ${expiresInMinutes} minutes and can only be used once.`,
    'If you did not request this code, you can safely ignore this email.',
  ].join('\n');

  const html = `<!doctype html>
<html>
  <body style="margin:0;padding:24px;background-color:#F4F8F5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#072019;">
    <div style="max-width:460px;margin:0 auto;background:#ffffff;border:1px solid #d1e7dd;border-radius:12px;padding:28px;">
      <p style="margin:0 0 8px;font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#047857;">Benzil Learning Platform</p>
      <h1 style="margin:0 0 12px;font-size:20px;font-weight:700;color:#072019;">Verify your student email</h1>
      <p style="margin:0 0 20px;font-size:14px;line-height:1.5;color:#334155;">Hello ${safeName}, use the one-time password below to complete your student sign in:</p>
      <div style="margin:0 0 20px;padding:16px;text-align:center;background:#ecfdf5;border:1px solid #a7f3d0;border-radius:10px;font-family:'SFMono-Regular',Consolas,monospace;font-size:30px;font-weight:700;letter-spacing:0.28em;color:#063529;">
        ${safeCode}
      </div>
      <p style="margin:0;font-size:12px;line-height:1.5;color:#64748b;">This code expires in ${expiresInMinutes} minutes and can only be used once. If you did not request this sign-in, please ignore this email.</p>
    </div>
  </body>
</html>`;

  return { subject, text, html };
}

export async function sendOtpEmail(params: {
  to: string;
  fullName: string;
  code: string;
  expiresInSeconds: number;
}): Promise<{ ok: true; deliveryMode: 'email' | 'preview'; previewCode?: string } | { ok: false; status: number; error: string }> {
  const status = getEmailProviderStatus();
  const expiresInMinutes = Math.max(1, Math.round(params.expiresInSeconds / 60));
  const { subject, text, html } = buildOtpEmailContent(params.fullName, params.code, expiresInMinutes);

  if (status.provider === 'resend') {
    const apiKey = process.env.RESEND_API_KEY!.trim();
    const from = process.env.OTP_FROM_EMAIL!.trim();
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [params.to],
        subject,
        text,
        html,
      }),
    });

    if (!response.ok) {
      return {
        ok: false,
        status: 502,
        error: 'Unable to send verification email right now. Please try again in a moment.',
      };
    }
    return { ok: true, deliveryMode: 'email' };
  }

  if (status.provider === 'smtp') {
    const host = process.env.SMTP_HOST!.trim();
    const port = Number.parseInt(process.env.SMTP_PORT || '587', 10) || 587;
    const secure = process.env.SMTP_SECURE === 'true' || port === 465;
    const user = process.env.SMTP_USER!.trim();
    const pass = process.env.SMTP_PASS!.trim();
    const from = process.env.OTP_FROM_EMAIL?.trim() || user;

    try {
      const transporter = nodemailer.createTransport({
        host,
        port,
        secure,
        auth: { user, pass },
      });

      await transporter.sendMail({
        from,
        to: params.to,
        subject,
        text,
        html,
      });

      return { ok: true, deliveryMode: 'email' };
    } catch {
      return {
        ok: false,
        status: 502,
        error: 'Unable to deliver verification email via SMTP. Please check your email settings or try again later.',
      };
    }
  }

  if (status.provider === 'preview') {
    return { ok: true, deliveryMode: 'preview', previewCode: params.code };
  }

  return {
    ok: false,
    status: 503,
    error: 'Student email verification is not configured yet. Set RESEND_API_KEY or SMTP settings in server secrets.',
  };
}
