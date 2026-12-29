import crypto from 'node:crypto';
import { and, desc, eq } from 'drizzle-orm';
import { db } from '../../../src/db/index.ts';
import { auditLogs, bookings, tickets, trips } from '../../../src/db/schema.ts';
import { getDocumentSigningSecret } from '../config/env.ts';

export type ShareScope = 'booking' | 'ticket' | 'trip' | 'bundle';

export interface ShareTokenPayload {
  jti: string;
  ownerUserId: string;
  scope: ShareScope;
  targetIds: string[];
  label: string;
  viewOnly: true;
  exp: number; // Unix ms
  iat: number; // Unix ms
}

export function createDocumentShareToken(params: {
  ownerUserId: string;
  scope: ShareScope;
  targetIds: string[];
  label: string;
  ttlHours?: number;
}): { token: string; jti: string; expiresAt: string } {
  const safeHours = Math.min(24 * 30, Math.max(1, Math.floor(params.ttlHours ?? 72)));
  const iat = Date.now();
  const exp = iat + safeHours * 60 * 60 * 1000;
  const jti = crypto.randomBytes(12).toString('hex');

  const payload: ShareTokenPayload = {
    jti,
    ownerUserId: params.ownerUserId,
    scope: params.scope,
    targetIds: Array.from(new Set(params.targetIds)).slice(0, 25),
    label: params.label.trim().slice(0, 120),
    viewOnly: true,
    exp,
    iat,
  };

  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getDocumentSigningSecret())
    .update(`share:${encoded}`)
    .digest('base64url');

  return {
    token: `${encoded}.${sig}`,
    jti,
    expiresAt: new Date(exp).toISOString(),
  };
}

export function verifyDocumentShareTokenSignature(token: string): ShareTokenPayload | null {
  try {
    const parts = String(token ?? '').split('.');
    if (parts.length !== 2) return null;
    const [encoded, sig] = parts;
    if (!encoded || !sig) return null;

    const expected = crypto
      .createHmac('sha256', getDocumentSigningSecret())
      .update(`share:${encoded}`)
      .digest('base64url');

    const a = Buffer.from(sig, 'utf8');
    const b = Buffer.from(expected, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as ShareTokenPayload;
    if (
      !parsed.jti ||
      !parsed.ownerUserId ||
      !parsed.scope ||
      !Array.isArray(parsed.targetIds) ||
      typeof parsed.exp !== 'number'
    ) {
      return null;
    }
    if (Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function recordShareCreated(params: {
  ownerUserId: string;
  actorEmail: string;
  jti: string;
  scope: ShareScope;
  targetIds: string[];
  label: string;
  expiresAt: string;
}): Promise<void> {
  await db.insert(auditLogs).values({
    actorUserId: params.ownerUserId,
    actorEmail: params.actorEmail,
    action: 'SHARE_CREATED',
    module: 'DocumentShare',
    entityType: params.scope,
    entityId: params.jti,
    details: JSON.stringify({
      label: params.label,
      scope: params.scope,
      targetCount: params.targetIds.length,
      expiresAt: params.expiresAt,
    }),
  });
}

export async function revokeShareByJti(params: {
  ownerUserId: string;
  actorEmail: string;
  jti: string;
}): Promise<boolean> {
  const [created] = await db
    .select({ id: auditLogs.id })
    .from(auditLogs)
    .where(
      and(
        eq(auditLogs.module, 'DocumentShare'),
        eq(auditLogs.action, 'SHARE_CREATED'),
        eq(auditLogs.entityId, params.jti),
        eq(auditLogs.actorUserId, params.ownerUserId)
      )
    )
    .limit(1);

  if (!created) return false;

  const [alreadyRevoked] = await db
    .select({ id: auditLogs.id })
    .from(auditLogs)
    .where(
      and(
        eq(auditLogs.module, 'DocumentShare'),
        eq(auditLogs.action, 'SHARE_REVOKED'),
        eq(auditLogs.entityId, params.jti),
        eq(auditLogs.actorUserId, params.ownerUserId)
      )
    )
    .limit(1);

  if (alreadyRevoked) return true;

  await db.insert(auditLogs).values({
    actorUserId: params.ownerUserId,
    actorEmail: params.actorEmail,
    action: 'SHARE_REVOKED',
    module: 'DocumentShare',
    entityType: 'share',
    entityId: params.jti,
    details: JSON.stringify({ revokedAt: new Date().toISOString() }),
  });

  return true;
}

export async function isShareRevoked(jti: string): Promise<boolean> {
  const [revoked] = await db
    .select({ id: auditLogs.id })
    .from(auditLogs)
    .where(
      and(
        eq(auditLogs.module, 'DocumentShare'),
        eq(auditLogs.action, 'SHARE_REVOKED'),
        eq(auditLogs.entityId, jti)
      )
    )
    .limit(1);
  return Boolean(revoked);
}

export async function listUserDocumentShares(ownerUserId: string) {
  const rows = await db
    .select()
    .from(auditLogs)
    .where(and(eq(auditLogs.module, 'DocumentShare'), eq(auditLogs.actorUserId, ownerUserId)))
    .orderBy(desc(auditLogs.createdAt))
    .limit(100);

  const revokedSet = new Set(
    rows.filter((r) => r.action === 'SHARE_REVOKED').map((r) => r.entityId)
  );

  return rows
    .filter((r) => r.action === 'SHARE_CREATED')
    .map((r) => {
      let meta: { label?: string; scope?: string; targetCount?: number; expiresAt?: string } = {};
      try {
        meta = JSON.parse(r.details || '{}');
      } catch {
        meta = {};
      }
      const expiresAt = meta.expiresAt ?? '';
      const expired = expiresAt ? new Date(expiresAt).getTime() < Date.now() : false;
      const revoked = revokedSet.has(r.entityId);
      return {
        jti: r.entityId,
        label: meta.label || 'Shared travel item',
        scope: meta.scope || r.entityType,
        targetCount: meta.targetCount ?? 0,
        expiresAt,
        revoked,
        expired,
        active: !revoked && !expired,
        createdAt: r.createdAt.toISOString(),
      };
    });
}

/**
 * Resolves a verified, non-revoked share token to strictly view-only, PII-minimized records.
 */
export async function resolveSharedPayload(token: string): Promise<
  | { ok: false; status: number; error: string }
  | {
      ok: true;
      meta: {
        label: string;
        scope: ShareScope;
        expiresAt: string;
        viewOnly: true;
      };
      items: Array<Record<string, unknown>>;
    }
> {
  const payload = verifyDocumentShareTokenSignature(token);
  if (!payload) {
    return { ok: false, status: 403, error: 'This share link is invalid or has expired.' };
  }

  const revoked = await isShareRevoked(payload.jti);
  if (revoked) {
    return { ok: false, status: 410, error: 'This share link has been revoked by the owner.' };
  }

  const items: Array<Record<string, unknown>> = [];

  if (payload.scope === 'trip') {
    for (const tripId of payload.targetIds) {
      const [trip] = await db
        .select()
        .from(trips)
        .where(and(eq(trips.id, tripId), eq(trips.userId, payload.ownerUserId)))
        .limit(1);
      if (!trip) continue;
      items.push({
        kind: 'trip',
        title: trip.title,
        destinationName: trip.destinationName,
        origin: trip.origin,
        departureDate: trip.departureDate,
        returnDate: trip.returnDate,
        days: trip.days,
        nights: trip.nights,
        status: trip.status,
        itineraryHighlights: trip.itineraryHighlights ?? [],
      });
    }
  } else {
    for (const bookingId of payload.targetIds) {
      const [booking] = await db
        .select()
        .from(bookings)
        .where(and(eq(bookings.id, bookingId), eq(bookings.userId, payload.ownerUserId)))
        .limit(1);
      if (!booking) continue;

      const [ticket] = await db
        .select({
          ticketCode: tickets.ticketCode,
          issuerType: tickets.issuerType,
          documentKind: tickets.documentKind,
          status: tickets.status,
          pnr: tickets.pnr,
        })
        .from(tickets)
        .where(and(eq(tickets.bookingId, booking.id), eq(tickets.userId, payload.ownerUserId)))
        .limit(1);

      // Strictly redacted view-only projection (no email, phone, payment IDs, or card info)
      items.push({
        kind: payload.scope,
        reference: booking.reference,
        type: booking.type,
        title: booking.title,
        subtitle: booking.subtitle,
        provider: booking.provider,
        travelDate: booking.travelDate,
        travelDateTime: booking.travelDateTime || booking.travelDate,
        travelers: booking.travelers,
        seatsOrRooms: booking.seatsOrRooms,
        status: booking.status,
        paymentStatus: booking.paymentStatus,
        isDemo: Boolean(booking.isDemo),
        ticketCode: ticket?.ticketCode ?? null,
        pnr: ticket?.pnr ?? booking.providerRef ?? null,
        issuerType: ticket?.issuerType ?? null,
        cancellationPolicy: booking.cancellationPolicy,
      });
    }
  }

  if (items.length === 0) {
    return { ok: false, status: 404, error: 'Shared travel items are no longer available.' };
  }

  return {
    ok: true,
    meta: {
      label: payload.label,
      scope: payload.scope,
      expiresAt: new Date(payload.exp).toISOString(),
      viewOnly: true,
    },
    items,
  };
}
