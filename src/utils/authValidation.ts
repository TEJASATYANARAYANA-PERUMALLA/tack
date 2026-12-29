const COMMON_WEAK_PASSWORDS = new Set([
  'password1234',
  'password12345',
  '123456789012',
  'qwerty123456',
  'letmein12345',
  'tripmate1234',
  'welcome12345',
  'admin1234567',
]);

export function validateStrongPassword(password: string): string | null {
  if (password.length < 12) {
    return 'Password must be at least 12 characters long. Passphrases (e.g., 3–4 words) are great.';
  }
  if (password.length > 128) {
    return 'Password must be 128 characters or fewer.';
  }
  if (COMMON_WEAK_PASSWORDS.has(password.trim().toLowerCase())) {
    return 'That password is too common. Please choose a more unique passphrase.';
  }
  return null;
}

export interface PasswordStrengthChecks {
  minLength: boolean;
  uppercase: boolean;
  number: boolean;
  special: boolean;
}

export interface PasswordStrengthResult {
  checks: PasswordStrengthChecks;
  metCount: number;
  score: 0 | 1 | 2 | 3 | 4;
  percent: number;
  label: '' | 'Weak' | 'Fair' | 'Good' | 'Strong';
  tone: 'neutral' | 'weak' | 'fair' | 'good' | 'strong';
}

export function evaluatePasswordStrength(password: string): PasswordStrengthResult {
  const checks: PasswordStrengthChecks = {
    minLength: password.length >= 12,
    uppercase: /[A-Z]/.test(password),
    number: /\d/.test(password),
    special: /[^A-Za-z0-9\s]/.test(password),
  };

  if (!password.length) {
    return {
      checks,
      metCount: 0,
      score: 0,
      percent: 0,
      label: '',
      tone: 'neutral',
    };
  }

  const metCount = Object.values(checks).filter(Boolean).length;
  const isCommon = COMMON_WEAK_PASSWORDS.has(password.trim().toLowerCase());
  const rawScore = isCommon ? 1 : metCount;
  const score = Math.max(1, Math.min(4, rawScore)) as 1 | 2 | 3 | 4;

  const meta: Record<1 | 2 | 3 | 4, { label: PasswordStrengthResult['label']; tone: PasswordStrengthResult['tone']; percent: number }> = {
    1: { label: 'Weak', tone: 'weak', percent: 25 },
    2: { label: 'Fair', tone: 'fair', percent: 50 },
    3: { label: 'Good', tone: 'good', percent: 75 },
    4: { label: 'Strong', tone: 'strong', percent: 100 },
  };

  return {
    checks,
    metCount,
    score,
    ...meta[score],
  };
}

/**
 * Only allows safe relative in-app redirects to prevent open-redirect attacks.
 */
export function sanitizeNextPath(raw?: string | null): string {
  if (!raw || typeof raw !== 'string') return '/dashboard';
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\')) {
    return '/dashboard';
  }
  if (/^\/(login|signup|forgot-password|reset-password|verify-email)\b/i.test(trimmed)) {
    return '/dashboard';
  }
  return trimmed;
}
