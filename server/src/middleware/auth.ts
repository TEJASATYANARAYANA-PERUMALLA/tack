import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { eq } from 'drizzle-orm';
import { adminAuth } from '../../../src/lib/firebase-admin.ts';
import { db } from '../../../src/db/index.ts';
import { users, travelerProfiles, userSessions } from '../../../src/db/schema.ts';
import { env, isAdminEmail } from '../config/env.ts';
import {
  getPermissionsForRole,
  hasPermission,
  hashIpForAudit,
  normalizeRole,
  type CanonicalRole,
  type Permission,
} from '../security/rbac.ts';
import { recordSecurityEvent } from '../services/securityEventService.ts';
import { logger } from '../utils/logger.ts';

export interface DbUserRecord {
  id: string;
  uid: string;
  email: string;
  name: string;
  phone: string;
  city: string;
  role: string;
  canonicalRole: CanonicalRole;
  accountStatus: string;
  emailVerified: boolean;
  mfaEnabled: boolean;
  avatarInitials: string;
  memberSince: string;
}

export interface AuthRequest extends Request {
  firebaseUser?: DecodedIdToken;
  dbUser?: DbUserRecord;
}

function deriveInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'TM';
  return (
    parts
      .map((p) => p[0] ?? '')
      .join('')
      .toUpperCase()
      .slice(0, 2) || 'TM'
  );
}

function toDbUserRecord(row: typeof users.$inferSelect): DbUserRecord {
  return {
    id: row.id,
    uid: row.uid,
    email: row.email,
    name: row.name,
    phone: row.phone,
    city: row.city,
    role: row.role,
    canonicalRole: normalizeRole(row.role),
    accountStatus: row.accountStatus ?? 'ACTIVE',
    emailVerified: Boolean(row.emailVerified),
    mfaEnabled: Boolean(row.mfaEnabled),
    avatarInitials: row.avatarInitials,
    memberSince: row.memberSince,
  };
}

export async function syncFirebaseUser(
  decoded: DecodedIdToken,
  reqMeta?: { ip?: string; userAgent?: string }
): Promise<DbUserRecord> {
  const email = decoded.email ?? `${decoded.uid}@users.tripmate.local`;
  const displayName = decoded.name?.trim() || email.split('@')[0] || 'Traveler';
  const envAdmin = isAdminEmail(email);
  const emailVerified = Boolean(decoded.email_verified);
  const now = new Date();

  try {
    // Only assign 'admin' automatically on insert/sync if explicitly configured via ADMIN_EMAILS.
    // Existing persisted DB roles ('admin', 'support', 'content_manager') are preserved on conflict.
    const [upserted] = await db
      .insert(users)
      .values({
        uid: decoded.uid,
        email,
        name: displayName,
        avatarInitials: deriveInitials(displayName),
        role: envAdmin ? 'admin' : 'traveler',
        emailVerified,
        lastLoginAt: now,
        memberSince: now.getUTCFullYear().toString(),
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          emailVerified,
          lastLoginAt: now,
          updatedAt: now,
          ...(envAdmin ? { role: 'admin' } : {}),
        },
      })
      .returning();

    await db
      .insert(travelerProfiles)
      .values({ userId: upserted.id })
      .onConflictDoNothing({ target: travelerProfiles.userId });

    // Record hashed session identifier for audit/revocation (never stores raw ID token)
    const sessionSeed = `${decoded.uid}:${decoded.auth_time ?? decoded.iat ?? 0}`;
    const sessionIdentifier = crypto.createHash('sha256').update(sessionSeed).digest('hex').slice(0, 48);
    const expiresAt = decoded.exp
      ? new Date(decoded.exp * 1000)
      : new Date(Date.now() + 60 * 60 * 1000);

    await db
      .insert(userSessions)
      .values({
        userId: upserted.id,
        sessionIdentifier,
        ipHash: hashIpForAudit(reqMeta?.ip),
        userAgentSummary: (reqMeta?.userAgent ?? '').slice(0, 120),
        expiresAt,
      })
      .onConflictDoNothing({ target: userSessions.sessionIdentifier })
      .catch(() => {
        // Non-blocking session metadata write
      });

    return toDbUserRecord(upserted);
  } catch (error) {
    logger.error('Database user upsert failed', {
      error: error instanceof Error ? error.message : 'unknown',
    });
    throw new Error('Authentication service temporarily unavailable.', { cause: error });
  }
}

export async function requireAuth(
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    void recordSecurityEvent({
      eventType: 'AUTH_FAILURE',
      severity: 'INFO',
      ip: req.ip,
      routePath: req.baseUrl + req.path,
      outcome: 'blocked',
      metadata: { reason: 'missing_bearer_token' },
    });
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token, env.firebaseCheckRevoked);
    req.firebaseUser = decoded;
    const dbUser = await syncFirebaseUser(decoded, {
      ip: req.ip,
      userAgent: req.header('user-agent') ?? '',
    });

    if (dbUser.accountStatus === 'SUSPENDED') {
      void recordSecurityEvent({
        eventType: 'SUSPENDED_ACCOUNT_BLOCKED',
        severity: 'WARN',
        actorUserId: dbUser.id,
        ip: req.ip,
        routePath: req.baseUrl + req.path,
        outcome: 'blocked',
      });
      res.status(403).json({ error: 'This account is suspended. Please contact support.' });
      return;
    }

    // Enforce DB-backed session revocation when a user has signed out of all sessions
    const sessionSeed = `${decoded.uid}:${decoded.auth_time ?? decoded.iat ?? 0}`;
    const sessionIdentifier = crypto.createHash('sha256').update(sessionSeed).digest('hex').slice(0, 48);
    const [sessionRow] = await db
      .select({ revokedAt: userSessions.revokedAt })
      .from(userSessions)
      .where(eq(userSessions.sessionIdentifier, sessionIdentifier))
      .limit(1);
    if (sessionRow?.revokedAt) {
      void recordSecurityEvent({
        eventType: 'AUTH_FAILURE',
        severity: 'WARN',
        actorUserId: dbUser.id,
        ip: req.ip,
        routePath: req.baseUrl + req.path,
        outcome: 'blocked',
        metadata: { reason: 'session_revoked' },
      });
      res.status(401).json({ error: 'Your session has been revoked. Please sign in again.' });
      return;
    }

    req.dbUser = dbUser;
    next();
  } catch (error) {
    logger.warn('Firebase ID token verification failed', {
      reason: error instanceof Error ? error.message : 'invalid_token',
    });
    void recordSecurityEvent({
      eventType: 'AUTH_FAILURE',
      severity: 'WARN',
      ip: req.ip,
      routePath: req.baseUrl + req.path,
      outcome: 'blocked',
      metadata: { reason: 'invalid_or_expired_token' },
    });
    res.status(401).json({ error: 'Invalid or expired authentication token.' });
  }
}

export function requireVerifiedEmail(
  req: AuthRequest,
  res: Response,
  next: NextFunction
): void {
  if (!req.dbUser) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (!req.dbUser.emailVerified) {
    void recordSecurityEvent({
      eventType: 'AUTHZ_DENIED',
      severity: 'INFO',
      actorUserId: req.dbUser.id,
      ip: req.ip,
      routePath: req.baseUrl + req.path,
      outcome: 'blocked',
      metadata: { reason: 'email_not_verified' },
    });
    res.status(403).json({
      error: 'Please verify your email address before accessing this sensitive feature.',
      code: 'EMAIL_NOT_VERIFIED',
    });
    return;
  }
  next();
}

export async function optionalAuth(
  req: AuthRequest,
  _res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    next();
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    next();
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token, env.firebaseCheckRevoked);
    req.firebaseUser = decoded;
    const sessionSeed = `${decoded.uid}:${decoded.auth_time ?? decoded.iat ?? 0}`;
    const sessionIdentifier = crypto.createHash('sha256').update(sessionSeed).digest('hex').slice(0, 48);
    const [sessionRow] = await db
      .select({ revokedAt: userSessions.revokedAt })
      .from(userSessions)
      .where(eq(userSessions.sessionIdentifier, sessionIdentifier))
      .limit(1);
    if (sessionRow?.revokedAt) {
      next();
      return;
    }

    const [existing] = await db.select().from(users).where(eq(users.uid, decoded.uid)).limit(1);
    const dbUser = existing
      ? { ...toDbUserRecord(existing), emailVerified: Boolean(decoded.email_verified ?? existing.emailVerified) }
      : await syncFirebaseUser(decoded, { ip: req.ip, userAgent: req.header('user-agent') ?? '' });
    if (dbUser.accountStatus !== 'SUSPENDED') {
      req.dbUser = dbUser;
    }
  } catch {
    // Public routes continue unauthenticated if optional token fails
  }
  next();
}

export function requireRole(...allowedRoles: CanonicalRole[]) {
  const allowedSet = new Set(allowedRoles);
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.dbUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const role = normalizeRole(req.dbUser.role);
    if (!allowedSet.has(role)) {
      void recordSecurityEvent({
        eventType: 'AUTHZ_DENIED',
        severity: 'WARN',
        actorUserId: req.dbUser.id,
        ip: req.ip,
        routePath: req.baseUrl + req.path,
        outcome: 'blocked',
        metadata: { requiredRoles: allowedRoles.join(','), actualRole: role },
      });
      res.status(403).json({ error: 'Insufficient privileges for this action.' });
      return;
    }
    next();
  };
}

export function requirePermission(permission: Permission) {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.dbUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!hasPermission(req.dbUser.role, permission)) {
      void recordSecurityEvent({
        eventType: 'AUTHZ_DENIED',
        severity: 'WARN',
        actorUserId: req.dbUser.id,
        ip: req.ip,
        routePath: req.baseUrl + req.path,
        outcome: 'blocked',
        metadata: { requiredPermission: permission, actualRole: normalizeRole(req.dbUser.role) },
      });
      res.status(403).json({ error: 'Insufficient permissions for this action.' });
      return;
    }
    next();
  };
}

export function requireAdmin(
  req: AuthRequest,
  res: Response,
  next: NextFunction
): void {
  if (!req.dbUser) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (normalizeRole(req.dbUser.role) !== 'ADMIN') {
    void recordSecurityEvent({
      eventType: 'AUTHZ_DENIED',
      severity: 'WARN',
      actorUserId: req.dbUser.id,
      ip: req.ip,
      routePath: req.baseUrl + req.path,
      outcome: 'blocked',
      metadata: { requiredRole: 'ADMIN', actualRole: normalizeRole(req.dbUser.role) },
    });
    res.status(403).json({ error: 'Administrator privileges required.' });
    return;
  }
  next();
}

export { getPermissionsForRole, normalizeRole };
