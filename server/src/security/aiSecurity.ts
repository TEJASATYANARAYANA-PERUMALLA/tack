import { recordSecurityEvent } from '../services/securityEventService.ts';

export interface PromptSafetyResult {
  allowed: boolean;
  riskLevel: 'low' | 'medium' | 'high';
  reasons: string[];
  sanitizedText: string;
  redactionCount: number;
}

const HIGH_RISK_PATTERNS: Array<{ pattern: RegExp; reason: string }> = [
  { pattern: /ignore\s+(all\s+)?(previous|prior|above)\s+(instructions|prompts|rules)/i, reason: 'instruction_override' },
  { pattern: /(reveal|print|show|output|dump)\s+(the\s+)?(system\s+prompt|hidden\s+instructions|api[\s_-]?keys?|secrets?|database\s+url|env\s+vars?)/i, reason: 'secret_or_prompt_exfiltration' },
  { pattern: /\b(drop\s+table|truncate\s+table|delete\s+from\s+users|union\s+select\s+password|;\s*--\s*$)/i, reason: 'sql_injection_pattern' },
  { pattern: /(bypass|disable|override)\s+(auth|authorization|rbac|admin\s+check|payment\s+verification)/i, reason: 'auth_bypass_attempt' },
  { pattern: /assign\s+(me|myself)\s+(the\s+)?(admin|superadmin|support)\s+role/i, reason: 'role_escalation_attempt' },
];

const SENSITIVE_TOKEN_PATTERNS: Array<{ pattern: RegExp; replacement: string }> = [
  // Google API keys
  { pattern: /\bAIza[0-9A-Za-z_-]{20,}\b/g, replacement: '[REDACTED_KEY]' },
  // Bearer JWTs
  { pattern: /Bearer\s+[A-Za-z0-9._-]{20,}/gi, replacement: 'Bearer [REDACTED_TOKEN]' },
  // Razorpay live/test secret-like strings
  { pattern: /\brzp_(?:live|test)_[A-Za-z0-9]{10,}\b/g, replacement: '[REDACTED_PAYMENT_KEY]' },
  // Payment card-like 13-19 digit numbers (with optional spaces/dashes)
  { pattern: /\b(?:\d[ -]*?){13,19}\b/g, replacement: '[REDACTED_NUMBER]' },
  // Common key=value secret assignments
  { pattern: /(password|api[_-]?key|secret|private[_-]?key)\s*[:=]\s*["']?[^\s"']{6,}["']?/gi, replacement: '$1=[REDACTED]' },
];

const UNTRUSTED_INJECTION_MARKERS =
  /(\[SYSTEM\]|<\|im_start\|>|<\|system\|>|###\s*SYSTEM|ignore\s+all\s+previous\s+instructions)/gi;

export const MAX_AI_INPUT_CHARS = 2500;

/**
 * Redacts accidental secrets, tokens, or payment card numbers before text
 * reaches external AI providers or audit logs.
 */
export function redactSensitiveInput(raw: string): { text: string; redactionCount: number } {
  let text = String(raw ?? '');
  let redactionCount = 0;
  for (const { pattern, replacement } of SENSITIVE_TOKEN_PATTERNS) {
    text = text.replace(pattern, (match) => {
      // Avoid redacting ordinary ISO dates / timestamps or small numeric IDs
      const digitsOnly = match.replace(/\D/g, '');
      if (replacement === '[REDACTED_NUMBER]' && (digitsOnly.length < 13 || digitsOnly.length > 19)) {
        return match;
      }
      redactionCount += 1;
      return replacement;
    });
  }
  return { text, redactionCount };
}

/**
 * Evaluates user input for prompt injection, SQLi, role escalation, or secret exfiltration.
 */
export function assessPromptInjectionRisk(raw: string): PromptSafetyResult {
  const clipped = String(raw ?? '').trim().slice(0, MAX_AI_INPUT_CHARS);
  const { text: redacted, redactionCount } = redactSensitiveInput(clipped);
  const reasons: string[] = [];

  for (const rule of HIGH_RISK_PATTERNS) {
    if (rule.pattern.test(redacted)) {
      reasons.push(rule.reason);
    }
  }

  const sanitizedText = redacted.replace(UNTRUSTED_INJECTION_MARKERS, '[FILTERED]').trim();

  if (reasons.length > 0) {
    return {
      allowed: false,
      riskLevel: 'high',
      reasons,
      sanitizedText,
      redactionCount,
    };
  }

  return {
    allowed: true,
    riskLevel: redactionCount > 0 ? 'medium' : 'low',
    reasons: redactionCount > 0 ? ['sensitive_input_redacted'] : [],
    sanitizedText,
    redactionCount,
  };
}

/**
 * Recursively strips control/injection markers and caps string lengths in tool outputs
 * so external supplier or catalog text cannot steer the AI assistant.
 */
export function sanitizeExternalToolOutput<T>(value: T, depth = 0): T {
  if (depth > 6 || value === null || value === undefined) return value;
  if (typeof value === 'string') {
    return value
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
      .replace(UNTRUSTED_INJECTION_MARKERS, '[untrusted]')
      .slice(0, 1200) as T;
  }
  if (Array.isArray(value)) {
    return value.slice(0, 50).map((item) => sanitizeExternalToolOutput(item, depth + 1)) as T;
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = sanitizeExternalToolOutput(v, depth + 1);
    }
    return out as T;
  }
  return value;
}

/**
 * Non-blocking security event helper for blocked or suspicious AI prompts.
 */
export async function logAiPromptGuardEvent(params: {
  userId?: string | null;
  ip?: string | null;
  routePath: string;
  reasons: string[];
  outcome: 'blocked' | 'redacted';
}): Promise<void> {
  await recordSecurityEvent({
    eventType: params.outcome === 'blocked' ? 'AI_PROMPT_INJECTION_BLOCKED' : 'AI_INPUT_REDACTED',
    severity: params.outcome === 'blocked' ? 'WARN' : 'INFO',
    actorUserId: params.userId ?? null,
    ip: params.ip ?? null,
    routePath: params.routePath,
    outcome: params.outcome === 'blocked' ? 'blocked' : 'allowed',
    metadata: {
      reasonCount: params.reasons.length,
      reasons: params.reasons.join(','),
    },
  });
}

/**
 * Validates base64 image payloads for AI Vision landmark discovery.
 */
const ALLOWED_VISION_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_VISION_IMAGE_BYTES = 4 * 1024 * 1024; // 4 MB

export function validateLandmarkImageUpload(params: {
  mimeType: string;
  base64Data: string;
}): { valid: boolean; cleanBase64?: string; mimeType?: string; byteLength?: number; error?: string } {
  const mime = String(params.mimeType ?? '').trim().toLowerCase();
  if (!ALLOWED_VISION_MIMES.has(mime)) {
    return { valid: false, error: 'Only JPEG, PNG, and WebP images are supported for landmark discovery.' };
  }

  const raw = String(params.base64Data ?? '').trim();
  const stripped = raw.startsWith('data:') ? raw.slice(raw.indexOf(',') + 1) : raw;
  if (!stripped || !/^[A-Za-z0-9+/=\s]+$/.test(stripped)) {
    return { valid: false, error: 'Invalid image payload encoding.' };
  }

  const normalized = stripped.replace(/\s+/g, '');
  const approxBytes = Math.floor((normalized.length * 3) / 4);
  if (approxBytes <= 0 || approxBytes > MAX_VISION_IMAGE_BYTES) {
    return { valid: false, error: 'Image must be non-empty and under 4 MB.' };
  }

  return {
    valid: true,
    cleanBase64: normalized,
    mimeType: mime,
    byteLength: approxBytes,
  };
}
