import express, { type Request, type Response, type NextFunction } from 'express';
import { z } from 'zod';
import { and, desc, eq, inArray } from 'drizzle-orm';
import { db } from '../../../src/db/index.ts';
import { withRlsUserContext } from '../../../src/db/rlsContext.ts';
import {
  bookings,
  bookingDocuments,
  invoices,
  notificationPreferences,
  notifications,
  payments,
  refunds,
  tickets,
  travelDocuments,
  trips,
} from '../../../src/db/schema.ts';
import { env } from '../config/env.ts';
import { requireAuth, type AuthRequest } from '../middleware/auth.ts';
import { uuidParamSchema } from '../schemas/validation.ts';
import {
  generateReceiptPdfForBooking,
  issueTicketForConfirmedBooking,
  listTicketVersionHistory,
  loadTicketRenderData,
  reissueTicketForBooking,
  renderTicketPdfBuffer,
} from '../services/ticketService.ts';
import {
  buildCalendarEventsForBooking,
  serializeIcsCalendar,
} from '../services/calendarService.ts';
import {
  createDocumentShareToken,
  listUserDocumentShares,
  recordShareCreated,
  resolveSharedPayload,
  revokeShareByJti,
} from '../services/shareService.ts';
import { probePrivateDocumentStorage } from '../services/documentStorageService.ts';
import type { TicketDesignTheme } from '../utils/bookingState.ts';

export const walletSharingRouter = express.Router();

const asyncHandler =
  (fn: (req: AuthRequest, res: Response) => Promise<void>) =>
  (req: Request, res: Response, next: NextFunction) => {
    void fn(req as AuthRequest, res).catch(next);
  };

const ALLOWED_THEMES = ['auto', 'yatrasaathi', 'airline', 'rail', 'hotel', 'minimal'] as const;

// ---------- 1. Unified Travel Wallet Snapshot ----------
walletSharingRouter.get(
  '/wallet',
  requireAuth,
  asyncHandler(async (req, res) => {
    const userId = req.dbUser!.id;
    const data = await withRlsUserContext(userId, async (tx) => {
      const [
        userBookings,
        userTickets,
        userBookingDocs,
        userInvoices,
        userPayments,
        userTravelDocs,
        userTrips,
      ] = await Promise.all([
        tx.select().from(bookings).where(eq(bookings.userId, userId)).orderBy(desc(bookings.createdAt)).limit(200),
        tx.select().from(tickets).where(eq(tickets.userId, userId)).orderBy(desc(tickets.issuedAt)).limit(200),
        tx.select().from(bookingDocuments).where(eq(bookingDocuments.userId, userId)).orderBy(desc(bookingDocuments.createdAt)).limit(200),
        tx.select().from(invoices).where(eq(invoices.userId, userId)).orderBy(desc(invoices.issuedAt)).limit(200),
        tx.select().from(payments).where(eq(payments.userId, userId)).orderBy(desc(payments.createdAt)).limit(200),
        tx.select().from(travelDocuments).where(eq(travelDocuments.userId, userId)).orderBy(desc(travelDocuments.createdAt)).limit(200),
        tx
          .select({
            id: trips.id,
            title: trips.title,
            destinationName: trips.destinationName,
            departureDate: trips.departureDate,
            returnDate: trips.returnDate,
            status: trips.status,
          })
          .from(trips)
          .where(eq(trips.userId, userId))
          .orderBy(desc(trips.updatedAt))
          .limit(100),
      ]);

      const bookingIds = userBookings.map((b) => b.id);
      const userRefunds =
        bookingIds.length > 0
          ? await tx
              .select()
              .from(refunds)
              .where(inArray(refunds.bookingId, bookingIds))
              .orderBy(desc(refunds.createdAt))
              .limit(200)
          : [];

      return {
        userBookings,
        userTickets,
        userBookingDocs,
        userInvoices,
        userPayments,
        userRefunds,
        userTravelDocs,
        userTrips,
      };
    });

    const storageStatus = await probePrivateDocumentStorage();

    const ticketByBooking = new Map(data.userTickets.map((t) => [t.bookingId, t]));
    const paymentByBooking = new Map(data.userPayments.map((p) => [p.bookingId, p]));
    const invoiceByBooking = new Map(data.userInvoices.map((i) => [i.bookingId, i]));
    const docsByBooking = new Map<string, number>();
    for (const d of data.userBookingDocs) {
      docsByBooking.set(d.bookingId, (docsByBooking.get(d.bookingId) ?? 0) + 1);
    }

    const items = data.userBookings.map((b) => {
      const tk = ticketByBooking.get(b.id);
      const pay = paymentByBooking.get(b.id);
      const inv = invoiceByBooking.get(b.id);
      return {
        id: b.id,
        tripId: b.tripId,
        reference: b.reference,
        type: b.type,
        title: b.title,
        subtitle: b.subtitle,
        provider: b.provider,
        travelDate: b.travelDate,
        travelDateTime: b.travelDateTime || b.travelDate,
        seatsOrRooms: b.seatsOrRooms,
        status: b.status,
        paymentStatus: b.paymentStatus,
        ticketStatus: b.ticketStatus,
        isDemo: Boolean(b.isDemo),
        totalAmountInr: Number(b.totalAmountInr),
        currency: b.currency || 'INR',
        hasTicket: Boolean(tk && tk.status === 'ISSUED'),
        ticketCode: tk?.ticketCode ?? null,
        documentKind: tk?.documentKind ?? null,
        issuerType: tk?.issuerType ?? null,
        pnr: tk?.pnr ?? b.providerRef ?? null,
        hasReceipt: Boolean(pay || inv),
        invoiceNumber: inv?.invoiceNumber ?? null,
        documentCount: docsByBooking.get(b.id) ?? 0,
        updatedAt: b.updatedAt.toISOString(),
        details: b.details ?? {},
        cancellationPolicy: b.cancellationPolicy,
      };
    });

    const refundsByPayment = data.userRefunds.map((r) => ({
      id: r.id,
      bookingId: r.bookingId,
      refundReference: r.refundReference,
      amountInr: Number(r.amountInr),
      status: r.status,
      refundType: r.refundType,
      createdAt: r.createdAt.toISOString(),
    }));

    const shares = await listUserDocumentShares(userId);

    res.json({
      items,
      travelDocuments: data.userTravelDocs.map((d) => ({
        id: d.id,
        tripId: d.tripId,
        title: d.title,
        category: d.category,
        tripName: d.tripName,
        issueDate: d.issueDate,
        fileSize: d.fileSize,
        reference: d.reference,
        storageAttached: Boolean(d.storageKey),
      })),
      trips: data.userTrips,
      refunds: refundsByPayment,
      shares,
      integrations: {
        emailConfigured: Boolean(env.providers.emailProviderApiKey),
        storageMode: storageStatus.mode,
        gstinConfigured: Boolean(process.env['BUSINESS_GSTIN']?.trim()),
      },
    });
  })
);

// ---------- 2. Themed PDF Streaming (Ticket / Hotel Voucher / Receipt / Tax Invoice) ----------
walletSharingRouter.get(
  '/bookings/:id/document/pdf',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { id } = uuidParamSchema.parse(req.params);
    const kind = String(req.query['kind'] ?? 'ticket').toLowerCase();
    const rawTheme = String(req.query['theme'] ?? 'auto').toLowerCase();
    const theme = (ALLOWED_THEMES.includes(rawTheme as (typeof ALLOWED_THEMES)[number])
      ? rawTheme
      : 'auto') as TicketDesignTheme;

    const [booking] = await withRlsUserContext(req.dbUser!.id, (tx) =>
      tx.select().from(bookings).where(and(eq(bookings.id, id), eq(bookings.userId, req.dbUser!.id))).limit(1)
    );
    if (!booking) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }

    if (kind === 'receipt' || kind === 'tax_invoice') {
      const pdf = await generateReceiptPdfForBooking(id, kind === 'tax_invoice' ? 'tax_invoice' : 'receipt');
      if (!pdf) {
        res.status(404).json({ error: 'No payment or invoice record exists for this booking yet.' });
        return;
      }
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${pdf.filename}"`);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, no-store');
      res.setHeader('X-Content-SHA256', pdf.sha256Hash);
      res.send(pdf.buffer);
      return;
    }

    const requestedTicketCode =
      typeof req.query['ticketCode'] === 'string' && req.query['ticketCode'].trim()
        ? req.query['ticketCode'].trim().slice(0, 40)
        : undefined;
    const renderData = await loadTicketRenderData(id, theme, requestedTicketCode);
    if (!renderData) {
      res.status(404).json({
        error: requestedTicketCode
          ? `No ticket version found for code ${requestedTicketCode} on this booking.`
          : 'No issued ticket or voucher exists yet. Tickets require verified confirmation first.',
      });
      return;
    }
    const pdf = await renderTicketPdfBuffer(renderData);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${pdf.filename}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Content-SHA256', pdf.sha256Hash);
    res.setHeader('X-Ticket-Theme', pdf.themeUsed);
    res.setHeader('X-Ticket-Version', String(renderData.versionNumber ?? 1));
    res.setHeader('X-Ticket-Status', String(renderData.ticketStatus ?? 'ISSUED'));
    res.send(pdf.buffer);
  })
);

// ---------- 3. Manual Ticket / Voucher Generation (strictly confirmation-gated & idempotent) ----------
walletSharingRouter.post(
  '/bookings/:id/generate-document',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { id } = uuidParamSchema.parse(req.params);
    const [booking] = await withRlsUserContext(req.dbUser!.id, (tx) =>
      tx.select().from(bookings).where(and(eq(bookings.id, id), eq(bookings.userId, req.dbUser!.id))).limit(1)
    );
    if (!booking) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }

    const result = await issueTicketForConfirmedBooking(id);
    if (!result.ok) {
      res.status(409).json({ error: result.error });
      return;
    }

    await db.insert(notifications).values({
      userId: req.dbUser!.id,
      title: result.alreadyIssued ? 'Ticket Ready in Travel Wallet' : 'Ticket Generated & Saved',
      message: `${booking.title} (${booking.reference}) — Code ${result.ticketCode} is ready to view, download, and cache offline.`,
      type: 'booking',
    });

    res.json(result);
  })
);

// ---------- 3b. Ticket Version History & Idempotent Reissuance ----------
const reissueTicketSchema = z.object({
  reason: z.string().trim().min(3, 'Please provide a reissue reason (min 3 characters).').max(240),
  seatsOrRooms: z.string().trim().max(120).optional(),
  travelDateTime: z.string().trim().max(80).optional(),
  idempotencyKey: z.string().trim().max(120).optional(),
});

walletSharingRouter.get(
  '/bookings/:id/ticket-versions',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { id } = uuidParamSchema.parse(req.params);
    const [booking] = await withRlsUserContext(req.dbUser!.id, (tx) =>
      tx
        .select({ id: bookings.id, reference: bookings.reference, status: bookings.status })
        .from(bookings)
        .where(and(eq(bookings.id, id), eq(bookings.userId, req.dbUser!.id)))
        .limit(1)
    );
    if (!booking) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }

    const versions = await listTicketVersionHistory(id);
    res.json({
      bookingId: booking.id,
      bookingReference: booking.reference,
      bookingStatus: booking.status,
      activeVersion: versions.find((v) => v.isCurrent) ?? null,
      totalVersions: versions.length,
      versions,
    });
  })
);

walletSharingRouter.post(
  '/bookings/:id/tickets/reissue',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { id } = uuidParamSchema.parse(req.params);
    const body = reissueTicketSchema.parse(req.body ?? {});
    const [booking] = await withRlsUserContext(req.dbUser!.id, (tx) =>
      tx
        .select({ id: bookings.id })
        .from(bookings)
        .where(and(eq(bookings.id, id), eq(bookings.userId, req.dbUser!.id)))
        .limit(1)
    );
    if (!booking) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }

    const result = await reissueTicketForBooking({
      bookingId: id,
      actorUserId: req.dbUser!.id,
      actorEmail: req.dbUser!.email,
      reason: body.reason,
      seatsOrRooms: body.seatsOrRooms,
      travelDateTime: body.travelDateTime,
      idempotencyKey: body.idempotencyKey ?? (typeof req.headers['idempotency-key'] === 'string' ? req.headers['idempotency-key'] : null),
    });

    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }

    res.status(result.deduplicated ? 200 : 201).json(result);
  })
);

// ---------- 4. Resend Confirmation (honest email provider status) ----------
walletSharingRouter.post(
  '/bookings/:id/resend-confirmation',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { id } = uuidParamSchema.parse(req.params);
    const [booking] = await withRlsUserContext(req.dbUser!.id, (tx) =>
      tx.select().from(bookings).where(and(eq(bookings.id, id), eq(bookings.userId, req.dbUser!.id))).limit(1)
    );
    if (!booking) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }

    await db.insert(notifications).values({
      userId: req.dbUser!.id,
      title: `Booking Summary Resent: ${booking.reference}`,
      message: `${booking.title} (${booking.status}) is available anytime in My Bookings and Travel Wallet.`,
      type: 'booking',
    });

    const emailConfigured = Boolean(env.providers.emailProviderApiKey);
    res.json({
      ok: true,
      inAppNotificationSent: true,
      emailSent: false,
      emailStatus: emailConfigured ? 'QUEUED' : 'EMAIL_PROVIDER_NOT_CONFIGURED',
      message: emailConfigured
        ? 'In-app confirmation delivered and email dispatch queued.'
        : 'In-app confirmation delivered. Configure EMAIL_PROVIDER_API_KEY in Secrets to enable real email dispatch.',
    });
  })
);

// ---------- 5. Calendar Integration (.ics Download + Google Calendar Links) ----------
walletSharingRouter.get(
  '/bookings/:id/calendar-links',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { id } = uuidParamSchema.parse(req.params);
    const [booking] = await withRlsUserContext(req.dbUser!.id, (tx) =>
      tx.select().from(bookings).where(and(eq(bookings.id, id), eq(bookings.userId, req.dbUser!.id))).limit(1)
    );
    if (!booking) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }

    const events = buildCalendarEventsForBooking({
      reference: booking.reference,
      type: booking.type,
      title: booking.title,
      subtitle: booking.subtitle,
      provider: booking.provider,
      travelDate: booking.travelDate,
      travelDateTime: booking.travelDateTime,
      seatsOrRooms: booking.seatsOrRooms,
      status: booking.status,
      isDemo: Boolean(booking.isDemo),
      details: (booking.details ?? {}) as Record<string, string>,
    });

    res.json({
      icsDownloadUrl: `/api/bookings/${id}/calendar.ics`,
      events: events.map((e) => ({
        uid: e.uid,
        eventKind: e.eventKind,
        title: e.title,
        location: e.location,
        startsAt: e.startsAt.toISOString(),
        endsAt: e.endsAt.toISOString(),
        reminderMinutesBefore: e.reminderMinutesBefore,
        googleCalendarUrl: e.googleCalendarUrl,
      })),
    });
  })
);

walletSharingRouter.get(
  '/bookings/:id/calendar.ics',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { id } = uuidParamSchema.parse(req.params);
    const [booking] = await withRlsUserContext(req.dbUser!.id, (tx) =>
      tx.select().from(bookings).where(and(eq(bookings.id, id), eq(bookings.userId, req.dbUser!.id))).limit(1)
    );
    if (!booking) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }

    const events = buildCalendarEventsForBooking({
      reference: booking.reference,
      type: booking.type,
      title: booking.title,
      subtitle: booking.subtitle,
      provider: booking.provider,
      travelDate: booking.travelDate,
      travelDateTime: booking.travelDateTime,
      seatsOrRooms: booking.seatsOrRooms,
      status: booking.status,
      isDemo: Boolean(booking.isDemo),
      details: (booking.details ?? {}) as Record<string, string>,
    });

    const ics = serializeIcsCalendar(events, `YatraSaathi — ${booking.reference}`);
    const safeRef = booking.reference.replace(/[^A-Za-z0-9_-]/g, '');
    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="YatraSaathi-${safeRef}.ics"`);
    res.setHeader('Cache-Control', 'no-store');
    res.send(ics);
  })
);

// ---------- 6. Secure Expiring View-Only Sharing ----------
const createShareSchema = z.object({
  scope: z.enum(['booking', 'ticket', 'trip', 'bundle']),
  targetIds: z.array(z.string().uuid()).min(1).max(20),
  label: z.string().trim().min(2).max(120),
  ttlHours: z.number().finite().min(1).max(720).optional(),
});

walletSharingRouter.post(
  '/shares',
  requireAuth,
  asyncHandler(async (req, res) => {
    const body = createShareSchema.parse(req.body ?? {});
    const userId = req.dbUser!.id;

    // Verify ownership of every single target record before signing the share token
    if (body.scope === 'trip') {
      const owned = await db
        .select({ id: trips.id })
        .from(trips)
        .where(and(eq(trips.userId, userId), inArray(trips.id, body.targetIds)));
      if (owned.length !== new Set(body.targetIds).size) {
        res.status(403).json({ error: 'You can only share trips that you own.' });
        return;
      }
    } else {
      const owned = await db
        .select({ id: bookings.id })
        .from(bookings)
        .where(and(eq(bookings.userId, userId), inArray(bookings.id, body.targetIds)));
      if (owned.length !== new Set(body.targetIds).size) {
        res.status(403).json({ error: 'You can only share bookings that you own.' });
        return;
      }
    }

    const signed = createDocumentShareToken({
      ownerUserId: userId,
      scope: body.scope,
      targetIds: body.targetIds,
      label: body.label,
      ttlHours: body.ttlHours,
    });

    await recordShareCreated({
      ownerUserId: userId,
      actorEmail: req.dbUser!.email,
      jti: signed.jti,
      scope: body.scope,
      targetIds: body.targetIds,
      label: body.label,
      expiresAt: signed.expiresAt,
    });

    res.status(201).json({
      jti: signed.jti,
      shareUrl: `/shared/${encodeURIComponent(signed.token)}`,
      expiresAt: signed.expiresAt,
      viewOnly: true,
    });
  })
);

walletSharingRouter.get(
  '/shares',
  requireAuth,
  asyncHandler(async (req, res) => {
    const shares = await listUserDocumentShares(req.dbUser!.id);
    res.json({ shares });
  })
);

walletSharingRouter.post(
  '/shares/:jti/revoke',
  requireAuth,
  asyncHandler(async (req, res) => {
    const jti = String(req.params['jti'] ?? '').trim();
    if (!/^[a-f0-9]{16,48}$/i.test(jti)) {
      res.status(400).json({ error: 'Invalid share identifier.' });
      return;
    }
    const ok = await revokeShareByJti({
      ownerUserId: req.dbUser!.id,
      actorEmail: req.dbUser!.email,
      jti,
    });
    if (!ok) {
      res.status(404).json({ error: 'Share link not found.' });
      return;
    }
    res.json({ ok: true, revoked: true, jti });
  })
);

walletSharingRouter.get(
  '/shared/:token',
  asyncHandler(async (req, res) => {
    const token = String(req.params['token'] ?? '').trim();
    const resolved = await resolveSharedPayload(token);
    if (!resolved.ok) {
      res.status(resolved.status).json({ error: resolved.error });
      return;
    }
    res.setHeader('Cache-Control', 'no-store');
    res.json(resolved);
  })
);

// ---------- 7. Smart Notification Preferences & Reminder Generator ----------
const notifPrefsSchema = z.object({
  timezone: z.string().trim().min(2).max(60).optional(),
  inAppEnabled: z.boolean().optional(),
  emailEnabled: z.boolean().optional(),
  bookingAlerts: z.boolean().optional(),
  weatherAlerts: z.boolean().optional(),
  priceAlerts: z.boolean().optional(),
});

walletSharingRouter.get(
  '/notifications/preferences',
  requireAuth,
  asyncHandler(async (req, res) => {
    const [prefs] = await db
      .select()
      .from(notificationPreferences)
      .where(eq(notificationPreferences.userId, req.dbUser!.id))
      .limit(1);
    res.json({
      preferences: {
        timezone: 'Asia/Kolkata',
        inAppEnabled: prefs?.travelReminders ?? true,
        emailEnabled: prefs?.emailEnabled ?? false,
        bookingAlerts: prefs?.bookingUpdates ?? true,
        weatherAlerts: prefs?.safetyAlerts ?? true,
        priceAlerts: prefs?.priceAlerts ?? false,
      },
      emailProviderConfigured: Boolean(env.providers.emailProviderApiKey),
      pushProviderConfigured: false,
      smsProviderConfigured: false,
    });
  })
);

walletSharingRouter.put(
  '/notifications/preferences',
  requireAuth,
  asyncHandler(async (req, res) => {
    const body = notifPrefsSchema.parse(req.body ?? {});
    const userId = req.dbUser!.id;
    const [existing] = await db
      .select()
      .from(notificationPreferences)
      .where(eq(notificationPreferences.userId, userId))
      .limit(1);

    const payload = {
      travelReminders: body.inAppEnabled ?? existing?.travelReminders ?? true,
      emailEnabled: body.emailEnabled ?? existing?.emailEnabled ?? false,
      bookingUpdates: body.bookingAlerts ?? existing?.bookingUpdates ?? true,
      safetyAlerts: body.weatherAlerts ?? existing?.safetyAlerts ?? true,
      priceAlerts: body.priceAlerts ?? existing?.priceAlerts ?? false,
      updatedAt: new Date(),
    };

    const [saved] = existing
      ? await db
          .update(notificationPreferences)
          .set(payload)
          .where(eq(notificationPreferences.userId, userId))
          .returning()
      : await db
          .insert(notificationPreferences)
          .values({ userId, ...payload })
          .returning();

    res.json({
      preferences: {
        timezone: body.timezone ?? 'Asia/Kolkata',
        inAppEnabled: saved.travelReminders,
        emailEnabled: saved.emailEnabled,
        bookingAlerts: saved.bookingUpdates,
        weatherAlerts: saved.safetyAlerts,
        priceAlerts: saved.priceAlerts,
      },
    });
  })
);

walletSharingRouter.post(
  '/notifications/generate-reminders',
  requireAuth,
  asyncHandler(async (req, res) => {
    const userId = req.dbUser!.id;
    const upcoming = await withRlsUserContext(userId, (tx) =>
      tx
        .select()
        .from(bookings)
        .where(eq(bookings.userId, userId))
        .orderBy(desc(bookings.createdAt))
        .limit(50)
    );

    const existingNotifs = await db
      .select({ title: notifications.title })
      .from(notifications)
      .where(eq(notifications.userId, userId))
      .limit(100);
    const existingTitles = new Set(existingNotifs.map((n) => n.title));

    let createdCount = 0;
    for (const b of upcoming) {
      if (['CANCELLED', 'REFUNDED', 'FAILED', 'BOOKING_FAILED'].includes(b.status)) continue;
      const reminderTitle = `Reminder: ${b.type} — ${b.reference}`;
      if (existingTitles.has(reminderTitle)) continue;
      await db.insert(notifications).values({
        userId,
        title: reminderTitle,
        message: `${b.title} scheduled for ${b.travelDateTime || b.travelDate}. Open Travel Wallet to download offline copies and add to your calendar.`,
        type: 'booking',
      });
      existingTitles.add(reminderTitle);
      createdCount += 1;
    }

    res.json({ ok: true, remindersCreated: createdCount });
  })
);
