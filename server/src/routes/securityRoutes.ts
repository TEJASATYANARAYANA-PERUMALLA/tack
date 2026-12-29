import express, { type Request, type Response, type NextFunction } from 'express';
import { z } from 'zod';
import { and, desc, eq, sql } from 'drizzle-orm';
import { db } from '../../../src/db/index.ts';
import { withRlsUserContext } from '../../../src/db/rlsContext.ts';
import {
  auditLogs,
  bookings,
  countries,
  countryAttractions,
  destinationVideos,
  notifications,
  payments,
  privacyRequests,
  sacredPlaces,
  savedPlaces,
  supportTickets,
  temples,
  travelDocuments,
  travelerProfiles,
  trips,
  userSessions,
  users,
} from '../../../src/db/schema.ts';
import {
  requireAuth,
  requirePermission,
  type AuthRequest,
} from '../middleware/auth.ts';
import { adminAuth } from '../../../src/lib/firebase-admin.ts';
import { authSensitiveLimiter } from '../middleware/security.ts';
import {
  buildMinimizedSupportUserView,
  CANONICAL_ROLES,
  generateSignedDocumentToken,
  normalizeRole,
  roleToStorageValue,
  validateDocumentUpload,
  verifySignedDocumentToken,
} from '../security/rbac.ts';
import {
  getSecurityDashboardSnapshot,
  recordSecurityEvent,
} from '../services/securityEventService.ts';
import {
  downloadPrivateDocumentBuffer,
  probePrivateDocumentStorage,
} from '../services/documentStorageService.ts';
import { uuidParamSchema } from '../schemas/validation.ts';

export const securityRouter = express.Router();

const asyncHandler =
  (fn: (req: AuthRequest, res: Response) => Promise<void>) =>
  (req: Request, res: Response, next: NextFunction) => {
    fn(req as AuthRequest, res).catch(next);
  };

// ---------- Session Audit & Revocation ----------
securityRouter.get(
  '/auth/sessions',
  requireAuth,
  asyncHandler(async (req, res) => {
    const rows = await withRlsUserContext(req.dbUser!.id, (tx) =>
      tx
        .select({
          id: userSessions.id,
          userAgentSummary: userSessions.userAgentSummary,
          createdAt: userSessions.createdAt,
          expiresAt: userSessions.expiresAt,
          revokedAt: userSessions.revokedAt,
        })
        .from(userSessions)
        .where(eq(userSessions.userId, req.dbUser!.id))
        .orderBy(desc(userSessions.createdAt))
        .limit(20)
    );
    res.json({ sessions: rows });
  })
);

securityRouter.post(
  '/auth/logout-all',
  requireAuth,
  authSensitiveLimiter,
  asyncHandler(async (req, res) => {
    const now = new Date();
    await db
      .update(userSessions)
      .set({ revokedAt: now })
      .where(eq(userSessions.userId, req.dbUser!.id));
    let firebaseTokensRevoked = false;
    try {
      await adminAuth.revokeRefreshTokens(req.dbUser!.uid);
      firebaseTokensRevoked = true;
    } catch {
      // Zero-IAM preview environments may not grant identitytoolkit token revocation;
      // PostgreSQL user_sessions revocation above remains authoritative on API routes.
    }
    void recordSecurityEvent({
      eventType: 'SESSION_REVOKED',
      severity: 'INFO',
      actorUserId: req.dbUser!.id,
      ip: req.ip,
      routePath: '/api/auth/logout-all',
      outcome: 'allowed',
      metadata: { scope: 'all_recorded_sessions', firebaseTokensRevoked },
    });
    res.json({ ok: true, revokedAt: now.toISOString(), firebaseTokensRevoked });
  })
);

// ---------- User Privacy: Data Export & Account Deletion Workflow ----------
securityRouter.get(
  '/account/export',
  requireAuth,
  authSensitiveLimiter,
  asyncHandler(async (req, res) => {
    const userId = req.dbUser!.id;
    const [
      userRow,
      profileRow,
      tripRows,
      bookingRows,
      paymentRows,
      savedRows,
      docRows,
      notifRows,
      ticketRows,
    ] = await Promise.all([
      db
        .select({
          id: users.id,
          name: users.name,
          email: users.email,
          phone: users.phone,
          city: users.city,
          role: users.role,
          accountStatus: users.accountStatus,
          emailVerified: users.emailVerified,
          memberSince: users.memberSince,
          createdAt: users.createdAt,
        })
        .from(users)
        .where(eq(users.id, userId))
        .limit(1),
      db.select().from(travelerProfiles).where(eq(travelerProfiles.userId, userId)).limit(1),
      db.select().from(trips).where(eq(trips.userId, userId)).orderBy(desc(trips.createdAt)),
      db.select().from(bookings).where(eq(bookings.userId, userId)).orderBy(desc(bookings.createdAt)),
      db
        .select({
          id: payments.id,
          bookingRef: payments.bookingRef,
          provider: payments.provider,
          method: payments.method,
          amountInr: payments.amountInr,
          currency: payments.currency,
          status: payments.status,
          signatureVerified: payments.signatureVerified,
          createdAt: payments.createdAt,
        })
        .from(payments)
        .where(eq(payments.userId, userId))
        .orderBy(desc(payments.createdAt)),
      db.select().from(savedPlaces).where(eq(savedPlaces.userId, userId)),
      db
        .select({
          id: travelDocuments.id,
          title: travelDocuments.title,
          category: travelDocuments.category,
          tripName: travelDocuments.tripName,
          issueDate: travelDocuments.issueDate,
          fileSize: travelDocuments.fileSize,
          reference: travelDocuments.reference,
        })
        .from(travelDocuments)
        .where(eq(travelDocuments.userId, userId)),
      db
        .select({
          id: notifications.id,
          title: notifications.title,
          message: notifications.message,
          type: notifications.type,
          read: notifications.read,
          createdAt: notifications.createdAt,
        })
        .from(notifications)
        .where(eq(notifications.userId, userId))
        .limit(100),
      db
        .select({
          ticketCode: supportTickets.ticketCode,
          subject: supportTickets.subject,
          category: supportTickets.category,
          status: supportTickets.status,
          createdAt: supportTickets.createdAt,
        })
        .from(supportTickets)
        .where(eq(supportTickets.userId, userId)),
    ]);

    await db.insert(privacyRequests).values({
      userId,
      requestType: 'DATA_EXPORT',
      status: 'COMPLETED',
      notes: 'Self-service JSON export generated.',
      completedAt: new Date(),
    });

    void recordSecurityEvent({
      eventType: 'DATA_EXPORT',
      severity: 'INFO',
      actorUserId: userId,
      ip: req.ip,
      routePath: '/api/account/export',
      outcome: 'allowed',
    });

    res.setHeader('Content-Disposition', 'attachment; filename="tripmate-account-export.json"');
    res.json({
      exportedAt: new Date().toISOString(),
      account: userRow[0] ?? null,
      preferences: profileRow[0] ?? null,
      trips: tripRows,
      bookings: bookingRows,
      payments: paymentRows,
      savedPlaces: savedRows,
      documentsMetadata: docRows,
      notifications: notifRows,
      supportTickets: ticketRows,
    });
  })
);

const deleteAccountSchema = z.object({
  confirmation: z.literal('DELETE MY ACCOUNT'),
  reason: z.string().trim().max(300).optional(),
});

securityRouter.post(
  '/account/delete-request',
  requireAuth,
  authSensitiveLimiter,
  asyncHandler(async (req, res) => {
    const body = deleteAccountSchema.parse(req.body ?? {});
    const userId = req.dbUser!.id;
    const now = new Date();

    await db.transaction(async (tx) => {
      await tx
        .update(users)
        .set({
          accountStatus: 'DELETION_REQUESTED',
          deletionRequestedAt: now,
          updatedAt: now,
        })
        .where(eq(users.id, userId));

      await tx
        .update(userSessions)
        .set({ revokedAt: now })
        .where(eq(userSessions.userId, userId));

      await tx.insert(privacyRequests).values({
        userId,
        requestType: 'ACCOUNT_DELETION',
        status: 'PENDING',
        notes: body.reason ?? 'User requested account deletion via dashboard.',
      });

      await tx.insert(auditLogs).values({
        actorUserId: userId,
        actorEmail: req.dbUser!.email,
        action: 'Account Deletion Requested',
        module: 'Privacy',
        entityType: 'user',
        entityId: userId,
        details: 'Account marked DELETION_REQUESTED; recorded sessions revoked.',
      });
    });

    void recordSecurityEvent({
      eventType: 'DELETION_REQUESTED',
      severity: 'WARN',
      actorUserId: userId,
      ip: req.ip,
      routePath: '/api/account/delete-request',
      outcome: 'allowed',
    });

    res.json({
      ok: true,
      accountStatus: 'DELETION_REQUESTED',
      requestedAt: now.toISOString(),
      message:
        'Your account deletion request has been recorded and active sessions revoked. Retention policy review completes removal within 30 days.',
    });
  })
);

// ---------- Secure Document Validation & Short-Lived Signed Download URLs ----------
const validateUploadSchema = z.object({
  filename: z.string().min(1).max(200),
  mimeType: z.string().min(1).max(120),
  sizeBytes: z.number().finite().min(1),
});

securityRouter.post(
  '/documents/validate-upload',
  requireAuth,
  authSensitiveLimiter,
  asyncHandler(async (req, res) => {
    const body = validateUploadSchema.parse(req.body ?? {});
    const check = validateDocumentUpload(body);
    if (!check.valid) {
      void recordSecurityEvent({
        eventType: 'UPLOAD_REJECTED',
        severity: 'WARN',
        actorUserId: req.dbUser!.id,
        ip: req.ip,
        routePath: '/api/documents/validate-upload',
        outcome: 'blocked',
        metadata: { reason: check.error ?? 'invalid_file' },
      });
      res.status(400).json({ valid: false, error: check.error });
      return;
    }

    const storageStatus = await probePrivateDocumentStorage();
    res.status(storageStatus.mode === 'ACTIVE' ? 200 : 501).json({
      valid: true,
      safeFilename: check.safeFilename,
      extension: check.extension,
      storageConfigured: storageStatus.mode === 'ACTIVE',
      storageStatus: storageStatus.mode,
      message:
        storageStatus.mode === 'ACTIVE'
          ? 'File passed type, extension, and size validation (≤10 MB). Ready for private encrypted upload.'
          : `File passed type, extension, and size validation (≤10 MB). ${storageStatus.note}`,
    });
  })
);

securityRouter.get(
  '/documents/storage-status',
  requireAuth,
  asyncHandler(async (_req, res) => {
    const status = await probePrivateDocumentStorage();
    res.json(status);
  })
);

securityRouter.get(
  '/documents/:id/download-url',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { id } = uuidParamSchema.parse(req.params);
    const [doc] = await withRlsUserContext(req.dbUser!.id, (tx) =>
      tx
        .select()
        .from(travelDocuments)
        .where(and(eq(travelDocuments.id, id), eq(travelDocuments.userId, req.dbUser!.id)))
        .limit(1)
    );

    if (!doc) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }

    const { token, expiresAt } = generateSignedDocumentToken({
      docId: doc.id,
      userId: req.dbUser!.id,
      ttlSeconds: 300,
    });

    res.json({
      downloadUrl: `/api/documents/download?token=${encodeURIComponent(token)}`,
      expiresAt,
      storageAttached: Boolean(doc.storageKey),
      note: doc.storageKey
        ? 'Short-lived signed URL (5 minutes).'
        : 'Metadata-only record: no binary file is attached in private storage.',
    });
  })
);

securityRouter.get(
  '/documents/download',
  asyncHandler(async (req, res) => {
    const token = typeof req.query['token'] === 'string' ? req.query['token'] : '';
    const payload = verifySignedDocumentToken(token);
    if (!payload) {
      void recordSecurityEvent({
        eventType: 'AUTHZ_DENIED',
        severity: 'WARN',
        ip: req.ip,
        routePath: '/api/documents/download',
        outcome: 'blocked',
        metadata: { reason: 'invalid_or_expired_signed_doc_token' },
      });
      res.status(403).json({ error: 'Signed download URL is invalid or expired.' });
      return;
    }

    const [doc] = await db
      .select()
      .from(travelDocuments)
      .where(and(eq(travelDocuments.id, payload.docId), eq(travelDocuments.userId, payload.userId)))
      .limit(1);

    if (!doc) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }

    if (doc.storageKey) {
      const obj = await downloadPrivateDocumentBuffer({
        userId: payload.userId,
        storageKey: doc.storageKey,
      });
      if (!obj.ok) {
        res.status(503).json({ error: obj.error });
        return;
      }
      const safeName = doc.title.replace(/[^A-Za-z0-9._-]/g, '_').slice(0, 64) || 'document';
      res.setHeader('Content-Type', obj.contentType);
      res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, max-age=0, no-store');
      res.send(obj.buffer);
      return;
    }

    res.status(404).json({
      metadataOnly: true,
      title: doc.title,
      reference: doc.reference,
      message: 'No private binary file is attached to this document metadata record.',
    });
  })
);

// ---------- Admin Security Dashboard & RBAC Role Management ----------
securityRouter.get(
  '/admin/security-dashboard',
  requireAuth,
  requirePermission('security:view'),
  asyncHandler(async (_req, res) => {
    const snapshot = await getSecurityDashboardSnapshot();
    res.json(snapshot);
  })
);

const updateRoleSchema = z.object({
  role: z.enum(CANONICAL_ROLES),
});

securityRouter.patch(
  '/admin/users/:id/role',
  requireAuth,
  requirePermission('users:manage_roles'),
  asyncHandler(async (req, res) => {
    const { id } = uuidParamSchema.parse(req.params);
    const body = updateRoleSchema.parse(req.body ?? {});

    const [target] = await db.select().from(users).where(eq(users.id, id)).limit(1);
    if (!target) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    const currentCanonical = normalizeRole(target.role);
    if (target.id === req.dbUser!.id && currentCanonical === 'ADMIN' && body.role !== 'ADMIN') {
      res.status(400).json({ error: 'Administrators cannot remove their own ADMIN role.' });
      return;
    }

    const storageRole = roleToStorageValue(body.role);
    const [updated] = await db
      .update(users)
      .set({ role: storageRole, updatedAt: new Date() })
      .where(eq(users.id, id))
      .returning({
        id: users.id,
        name: users.name,
        email: users.email,
        role: users.role,
        accountStatus: users.accountStatus,
      });

    await db.insert(auditLogs).values({
      actorUserId: req.dbUser!.id,
      actorEmail: req.dbUser!.email,
      action: 'User Role Changed',
      module: 'Security',
      entityType: 'user',
      entityId: id,
      details: `Role changed from ${currentCanonical} to ${body.role}.`,
    });

    void recordSecurityEvent({
      eventType: 'ROLE_CHANGED',
      severity: 'WARN',
      actorUserId: req.dbUser!.id,
      ip: req.ip,
      routePath: '/api/admin/users/:id/role',
      outcome: 'allowed',
      metadata: { targetUserId: id, fromRole: currentCanonical, toRole: body.role },
    });

    res.json({
      user: {
        ...updated,
        canonicalRole: normalizeRole(updated.role),
      },
    });
  })
);

// ---------- SUPPORT Role: Minimized User Context & Ticket Queue ----------
securityRouter.get(
  '/support/users/:id',
  requireAuth,
  requirePermission('support:view_limited'),
  asyncHandler(async (req, res) => {
    const { id } = uuidParamSchema.parse(req.params);
    const [target] = await db
      .select({
        id: users.id,
        name: users.name,
        email: users.email,
        city: users.city,
        role: users.role,
        accountStatus: users.accountStatus,
        memberSince: users.memberSince,
      })
      .from(users)
      .where(eq(users.id, id))
      .limit(1);
    if (!target) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    res.json({ user: buildMinimizedSupportUserView(target) });
  })
);

securityRouter.get(
  '/support/tickets/queue',
  requireAuth,
  requirePermission('support:tickets'),
  asyncHandler(async (_req, res) => {
    const rows = await db
      .select({
        id: supportTickets.id,
        ticketCode: supportTickets.ticketCode,
        customerName: supportTickets.customerName,
        subject: supportTickets.subject,
        category: supportTickets.category,
        priority: supportTickets.priority,
        status: supportTickets.status,
        createdAt: supportTickets.createdAt,
        updatedAt: supportTickets.updatedAt,
      })
      .from(supportTickets)
      .orderBy(desc(supportTickets.createdAt))
      .limit(100);
    res.json({ tickets: rows });
  })
);

// ---------- CONTENT_MANAGER Role: Content Inventory Only (No PII or Payments) ----------
securityRouter.get(
  '/content/summary',
  requireAuth,
  requirePermission('content:manage'),
  asyncHandler(async (_req, res) => {
    const [tCount, sCount, cCount, aCount, vCount] = await Promise.all([
      db.select({ count: sql<number>`count(*)::int` }).from(temples),
      db.select({ count: sql<number>`count(*)::int` }).from(sacredPlaces),
      db.select({ count: sql<number>`count(*)::int` }).from(countries),
      db.select({ count: sql<number>`count(*)::int` }).from(countryAttractions),
      db.select({ count: sql<number>`count(*)::int` }).from(destinationVideos),
    ]);
    res.json({
      temples: tCount[0]?.count ?? 0,
      sacredPlaces: sCount[0]?.count ?? 0,
      countries: cCount[0]?.count ?? 0,
      countryAttractions: aCount[0]?.count ?? 0,
      destinationVideos: vCount[0]?.count ?? 0,
    });
  })
);
