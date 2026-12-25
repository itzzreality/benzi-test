import assert from 'node:assert/strict';
import test from 'node:test';
import { createOtpStore } from '../../server/otpService.ts';
import {
  formatCountdownSeconds,
  isDisposableEmail,
  maskEmailAddress,
  sanitizeOtpInput,
  validateOtpCodeFormat,
  validateStudentOtpRequest,
} from './otp.ts';

test('isDisposableEmail flags known throwaway domains and subdomains', () => {
  assert.equal(isDisposableEmail('spam@mailinator.com'), true);
  assert.equal(isDisposableEmail('bot@sub.yopmail.com'), true);
  assert.equal(isDisposableEmail('temp@10minutemail.com'), true);
  assert.equal(isDisposableEmail('student@gmail.com'), false);
  assert.equal(isDisposableEmail('learner@university.edu'), false);
});

test('validateStudentOtpRequest blocks honeypot bots and disposable emails', () => {
  const bot = validateStudentOtpRequest({
    fullName: 'Spam Bot',
    email: 'bot@gmail.com',
    phone: '9876543210',
    website: 'https://spam.example',
  });
  assert.equal(bot.ok, false);

  const disposable = validateStudentOtpRequest({
    fullName: 'Temp User',
    email: 'abc@mailinator.com',
    phone: '9876543210',
  });
  assert.equal(disposable.ok, false);

  const valid = validateStudentOtpRequest({
    fullName: '  Amina Nair  ',
    email: ' AMINA@Gmail.COM ',
    phone: '+91 98765-43210',
  });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.fullName, 'Amina Nair');
    assert.equal(valid.email, 'amina@gmail.com');
    assert.equal(valid.phone, '+919876543210');
  }
});

test('sanitizeOtpInput, validateOtpCodeFormat, maskEmailAddress, and formatCountdownSeconds', () => {
  assert.equal(sanitizeOtpInput('12a3-45678'), '123456');
  assert.equal(validateOtpCodeFormat('123456'), true);
  assert.equal(validateOtpCodeFormat('12345'), false);
  assert.equal(validateOtpCodeFormat('12ab56'), false);
  assert.equal(maskEmailAddress('amina@gmail.com'), 'am***@gmail.com');
  assert.equal(maskEmailAddress('a@school.org'), 'a***@school.org');
  assert.equal(formatCountdownSeconds(599), '09:59');
  assert.equal(formatCountdownSeconds(0), '00:00');
  assert.equal(formatCountdownSeconds(-5), '00:00');
});

test('OTP store enforces single-use verification and signed proof token', () => {
  let clock = 1_000_000;
  const store = createOtpStore({
    secret: 'test-secret-key',
    now: () => clock,
    generateCode: () => '482910',
  });

  const issued = store.issueChallenge(
    { fullName: 'Amina Nair', email: 'amina@gmail.com', phone: '9876543210' },
    '198.51.100.1',
  );
  assert.equal(issued.ok, true);
  if (!issued.ok) return;

  const verified = store.verifyChallenge({
    challengeId: issued.challengeId,
    email: 'amina@gmail.com',
    code: '482910',
  });
  assert.equal(verified.ok, true);
  if (!verified.ok) return;

  const tokenCheck = store.verifySignedToken(verified.verificationToken);
  assert.equal(tokenCheck.valid, true);
  assert.equal(tokenCheck.email, 'amina@gmail.com');

  // Replaying same OTP fails because challenge is consumed
  const replay = store.verifyChallenge({
    challengeId: issued.challengeId,
    email: 'amina@gmail.com',
    code: '482910',
  });
  assert.equal(replay.ok, false);
});

test('OTP store enforces resend cooldown, per-email hourly cap, and per-IP cap', () => {
  let clock = 1_000_000;
  const store = createOtpStore({
    secret: 'test-secret-key',
    now: () => clock,
    generateCode: () => '112233',
    resendCooldownSeconds: 60,
    maxSendsPerEmailPerHour: 2,
    maxSendsPerIpPerWindow: 3,
    ipWindowSeconds: 900,
  });

  const first = store.issueChallenge(
    { fullName: 'Student One', email: 'one@gmail.com', phone: '9876543210' },
    '203.0.113.10',
  );
  assert.equal(first.ok, true);

  // Too soon -> cooldown 429
  clock += 10_000;
  const cooldownHit = store.issueChallenge(
    { fullName: 'Student One', email: 'one@gmail.com', phone: '9876543210' },
    '203.0.113.10',
  );
  assert.equal(cooldownHit.ok, false);
  if (!cooldownHit.ok) assert.equal(cooldownHit.status, 429);

  // After cooldown -> second send succeeds
  clock += 60_000;
  const second = store.issueChallenge(
    { fullName: 'Student One', email: 'one@gmail.com', phone: '9876543210' },
    '203.0.113.10',
  );
  assert.equal(second.ok, true);

  // Third send to same email within hour -> blocked
  clock += 65_000;
  const hourlyHit = store.issueChallenge(
    { fullName: 'Student One', email: 'one@gmail.com', phone: '9876543210' },
    '203.0.113.10',
  );
  assert.equal(hourlyHit.ok, false);
  if (!hourlyHit.ok) assert.equal(hourlyHit.status, 429);

  // Different email from same IP uses 3rd IP slot
  const thirdIp = store.issueChallenge(
    { fullName: 'Student Two', email: 'two@gmail.com', phone: '9876543211' },
    '203.0.113.10',
  );
  assert.equal(thirdIp.ok, true);

  // 4th send from same IP -> blocked by IP limiter
  const ipHit = store.issueChallenge(
    { fullName: 'Student Three', email: 'three@gmail.com', phone: '9876543212' },
    '203.0.113.10',
  );
  assert.equal(ipHit.ok, false);
  if (!ipHit.ok) assert.equal(ipHit.status, 429);
});

test('OTP store invalidates challenge after max wrong attempts and after expiry', () => {
  let clock = 2_000_000;
  const store = createOtpStore({
    secret: 'test-secret-key',
    now: () => clock,
    generateCode: () => '909090',
    maxVerifyAttempts: 3,
    ttlSeconds: 120,
  });

  const issued = store.issueChallenge(
    { fullName: 'Try Limit', email: 'limit@gmail.com', phone: '9876543210' },
    '192.0.2.5',
  );
  assert.equal(issued.ok, true);
  if (!issued.ok) return;

  assert.equal(store.verifyChallenge({ challengeId: issued.challengeId, email: 'limit@gmail.com', code: '111111' }).ok, false);
  assert.equal(store.verifyChallenge({ challengeId: issued.challengeId, email: 'limit@gmail.com', code: '222222' }).ok, false);
  const locked = store.verifyChallenge({ challengeId: issued.challengeId, email: 'limit@gmail.com', code: '333333' });
  assert.equal(locked.ok, false);
  if (!locked.ok) assert.equal(locked.remainingAttempts, 0);

  // Even the right code now fails because it was invalidated
  assert.equal(store.verifyChallenge({ challengeId: issued.challengeId, email: 'limit@gmail.com', code: '909090' }).ok, false);

  // Expiry check
  clock += 100_000;
  const issued2 = store.issueChallenge(
    { fullName: 'Expiry User', email: 'expiry@gmail.com', phone: '9876543210' },
    '192.0.2.6',
  );
  assert.equal(issued2.ok, true);
  if (!issued2.ok) return;

  clock += 121_000;
  const expired = store.verifyChallenge({
    challengeId: issued2.challengeId,
    email: 'expiry@gmail.com',
    code: '909090',
  });
  assert.equal(expired.ok, false);
});

test('OTP store rollback frees challenge and cooldown when email send fails', () => {
  let clock = 5_000_000;
  const store = createOtpStore({
    secret: 'test-secret-key',
    now: () => clock,
    generateCode: () => '555666',
  });

  const first = store.issueChallenge(
    { fullName: 'Rollback User', email: 'retry@gmail.com', phone: '9876543210' },
    '192.0.2.99',
  );
  assert.equal(first.ok, true);
  if (!first.ok) return;

  store.rollbackIssuedChallenge(first.challengeId, first.email, '192.0.2.99');

  const second = store.issueChallenge(
    { fullName: 'Rollback User', email: 'retry@gmail.com', phone: '9876543210' },
    '192.0.2.99',
  );
  assert.equal(second.ok, true);
});
