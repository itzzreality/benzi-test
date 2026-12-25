export interface UserFormInput {
  fullName: string;
  email: string;
  phone: string;
}

export function validateEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function validatePhone(phone: string): boolean {
  const digits = phone.replace(/[^\d]/g, '');
  return digits.length >= 7 && digits.length <= 15;
}

export function validateUserForm(input: UserFormInput): Record<string, string> {
  const errors: Record<string, string> = {};
  if (input.fullName.trim().length < 2) {
    errors.fullName = 'Enter a full name (at least 2 characters).';
  }
  if (!validatePhone(input.phone)) {
    errors.phone = 'Enter a valid mobile number (7–15 digits).';
  }
  if (!validateEmail(input.email)) {
    errors.email = 'Enter a valid email address.';
  }
  return errors;
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function normalizePhone(phone: string): string {
  return phone.replace(/[^\d+]/g, '').trim();
}

export function generateId(prefix: string): string {
  const random = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${random}`;
}
