import crypto from 'node:crypto';
import path from 'node:path';
import { getDocumentSigningSecret } from '../config/env.ts';

export type CanonicalRole = 'USER' | 'ADMIN' | 'SUPPORT' | 'CONTENT_MANAGER';

export type Permission =
  | 'profile:own'
  | 'trips:own'
  | 'bookings:own'
  | 'payments:own'
  | 'support:tickets'
  | 'support:view_limited'
  | 'content:manage'
  | 'security:view'
  | 'users:manage_roles'
  | 'admin:all';

export const CANONICAL_ROLES: readonly CanonicalRole[] = [
  'USER',
  'ADMIN',
  'SUPPORT',
  'CONTENT_MANAGER',
] as const;

export const ROLE_PERMISSIONS: Record<CanonicalRole, readonly Permission[]> = {
  USER: ['profile:own', 'trips:own', 'bookings:own', 'payments:own'],
  SUPPORT: ['profile:own', 'support:tickets', 'support:view_limited'],
  CONTENT_MANAGER: ['profile:own', 'content:manage'],
  ADMIN: [
    'profile:own',
    'trips:own',
    'bookings:own',
    'payments:own',
    'support:tickets',
    'support:view_limited',
    'content:manage',
    'security:view',
    'users:manage_roles',
    'admin:all',
  ],
};

/**
 * Normalizes legacy DB roles ('traveler', 'admin') and canonical RBAC roles.
 * Unknown or tampered role strings always fall back to least-privilege 'USER'.
 */
export function normalizeRole(raw?: string | null): CanonicalRole {
  const cleaned = String(raw ?? '')
    .trim()
    .toUpperCase();
  if (cleaned === 'ADMIN') return 'ADMIN';
  if (cleaned === 'SUPPORT') return 'SUPPORT';
  if (cleaned === 'CONTENT_MANAGER') return 'CONTENT_MANAGER';
  return 'USER';
}

export function roleToStorageValue(role: CanonicalRole): string {
  switch (role) {
    case 'ADMIN':
      return 'admin';
    case 'SUPPORT':
      return 'support';
    case 'CONTENT_MANAGER':
      return 'content_manager';
    case 'USER':
    default:
      return 'traveler';
  }
}

export function getPermissionsForRole(rawRole?: string | null): readonly Permission[] {
  return ROLE_PERMISSIONS[normalizeRole(rawRole)];
}

export function hasPermission(rawRole: string | null | undefined, permission: Permission): boolean {
  const perms = getPermissionsForRole(rawRole);
  return perms.includes('admin:all') || perms.includes(permission);
}

/**
 * One-way truncated SHA-256 hash so raw client IP addresses are not stored in logs.
 */
export function hashIpForAudit(ip?: string | null): string {
  if (!ip) return '';
  return crypto.createHash('sha256').update(`tripmate-ip:${ip.trim()}`).digest('hex').slice(0, 16);
}

const FORBIDDEN_METADATA_KEYS =
  /password|secret|token|authorization|cookie|api[_-]?key|cvv|card[_-]?number|pan|private[_-]?key|credential|signature/i;

export function sanitizeSecurityMetadata(
  input?: Record<string, unknown>
): Record<string, unknown> {
  if (!input || typeof input !== 'object') return {};
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(input)) {
    if (FORBIDDEN_METADATA_KEYS.test(k)) {
      clean[k] = '[REDACTED]';
    } else if (typeof v === 'string') {
      clean[k] = v.slice(0, 240);
    } else if (typeof v === 'number' || typeof v === 'boolean' || v === null) {
      clean[k] = v;
    }
  }
  return clean;
}

// ---------- Safe File Upload Validation ----------
const ALLOWED_DOC_EXTENSIONS = new Set(['.pdf', '.png', '.jpg', '.jpeg', '.webp']);
const ALLOWED_DOC_MIME_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
]);
const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024; // 10 MB

export interface DocumentUploadValidationResult {
  valid: boolean;
  safeFilename?: string;
  extension?: string;
  error?: string;
}

export function validateDocumentUpload(params: {
  filename: string;
  mimeType: string;
  sizeBytes: number;
}): DocumentUploadValidationResult {
  const rawName = String(params.filename ?? '').trim();
  if (!rawName || rawName.length > 180) {
    return { valid: false, error: 'Filename must be between 1 and 180 characters.' };
  }
  if (rawName.includes('\0') || rawName.includes('..') || rawName.includes('/') || rawName.includes('\\')) {
    return { valid: false, error: 'Invalid filename: path traversal characters are not allowed.' };
  }

  const base = path.basename(rawName);
  const ext = path.extname(base).toLowerCase();
  if (!ALLOWED_DOC_EXTENSIONS.has(ext)) {
    return {
      valid: false,
      error: `File type "${ext || 'unknown'}" is not permitted. Only PDF, PNG, JPG, and WebP files are allowed.`,
    };
  }

  const mime = String(params.mimeType ?? '').trim().toLowerCase();
  if (!ALLOWED_DOC_MIME_TYPES.has(mime)) {
    return {
      valid: false,
      error: `MIME type "${mime || 'unknown'}" is not permitted for travel documents.`,
    };
  }

  if (!Number.isFinite(params.sizeBytes) || params.sizeBytes <= 0) {
    return { valid: false, error: 'File size must be a positive number of bytes.' };
  }
  if (params.sizeBytes > MAX_DOCUMENT_BYTES) {
    return { valid: false, error: 'File exceeds maximum allowed size of 10 MB.' };
  }

  const stem = base
    .slice(0, base.length - ext.length)
    .replace(/[^A-Za-z0-9_-]/g, '_')
    .slice(0, 64) || 'document';

  return {
    valid: true,
    safeFilename: `${stem}${ext}`,
    extension: ext,
  };
}

export function verifyUploadedFileMagicBytes(
  buffer: Buffer,
  extension: string
): { valid: boolean; detectedType?: string; error?: string } {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) {
    return { valid: false, error: 'File content is empty or truncated.' };
  }
  const ext = extension.toLowerCase();
  const isPdf =
    buffer[0] === 0x25 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x44 &&
    buffer[3] === 0x46 &&
    buffer[4] === 0x2d; // %PDF-
  const isPng =
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a;
  const isJpeg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  const isWebp =
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP';

  if (ext === '.pdf' && isPdf) return { valid: true, detectedType: 'application/pdf' };
  if (ext === '.png' && isPng) return { valid: true, detectedType: 'image/png' };
  if ((ext === '.jpg' || ext === '.jpeg') && isJpeg) return { valid: true, detectedType: 'image/jpeg' };
  if (ext === '.webp' && isWebp) return { valid: true, detectedType: 'image/webp' };

  return {
    valid: false,
    error: `File contents do not match the declared "${ext}" file signature.`,
  };
}

// ---------- Short-Lived Signed Document Download Tokens ----------
// Uses the centralized signing secret from env.ts (fails closed in production when unset).

export interface SignedDocumentPayload {
  docId: string;
  userId: string;
  exp: number; // Unix ms
}

export function generateSignedDocumentToken(params: {
  docId: string;
  userId: string;
  ttlSeconds?: number;
}): { token: string; expiresAt: string } {
  const ttl = Math.min(900, Math.max(60, Math.floor(params.ttlSeconds ?? 300))); // default 5 min, max 15 min
  const exp = Date.now() + ttl * 1000;
  const payload: SignedDocumentPayload = {
    docId: params.docId,
    userId: params.userId,
    exp,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getDocumentSigningSecret())
    .update(encoded)
    .digest('base64url');
  return {
    token: `${encoded}.${sig}`,
    expiresAt: new Date(exp).toISOString(),
  };
}

export function verifySignedDocumentToken(token: string): SignedDocumentPayload | null {
  try {
    const parts = String(token ?? '').split('.');
    if (parts.length !== 2) return null;
    const [encoded, sig] = parts;
    if (!encoded || !sig) return null;

    const expected = crypto
      .createHmac('sha256', getDocumentSigningSecret())
      .update(encoded)
      .digest('base64url');

    const a = Buffer.from(sig, 'utf8');
    const b = Buffer.from(expected, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SignedDocumentPayload;
    if (!payload.docId || !payload.userId || typeof payload.exp !== 'number') return null;
    if (Date.now() > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

/**
 * Strips sensitive fields so SUPPORT staff only receive minimal support context.
 */
export function buildMinimizedSupportUserView(user: {
  id: string;
  name: string;
  email: string;
  city: string;
  role: string;
  accountStatus?: string | null;
  memberSince: string;
}) {
  const [local, domain] = (user.email || '').split('@');
  const maskedEmail =
    local && domain
      ? `${local.slice(0, 2)}${'*'.repeat(Math.max(1, Math.min(5, local.length - 2)))}@${domain}`
      : 'masked';
  return {
    id: user.id,
    name: user.name,
    maskedEmail,
    city: user.city || 'Not specified',
    role: normalizeRole(user.role),
    accountStatus: user.accountStatus ?? 'ACTIVE',
    memberSince: user.memberSince,
  };
}
