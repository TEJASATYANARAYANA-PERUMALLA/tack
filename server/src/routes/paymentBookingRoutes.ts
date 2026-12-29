import express, { type Request, type Response, type NextFunction } from 'express';
import { z } from 'zod';
import { eq, desc, and, inArray } from 'drizzle-orm';
import { db } from '../../../src/db/index.ts';
import {
  bookings,
  bookingItems,
  bookingPassengers,
  bookingGuests,
  bookingStatusHistory,
  payments,
  refunds,
  providerBookings,
  tickets,
  bookingDocuments,
  cancellationRequests,
  coupons,
  paymentAuditLogs,
  bookingRecoveryJobs,
  invoices,
  trips,
} from '../../../src/db/schema.ts';
import { requireAuth, requireAdmin, type AuthRequest } from '../middleware/auth.ts';
import { bookingPaymentLimiter } from '../middleware/security.ts';
import {
  calculateServerPricing,
  generateBookingReference,
  normalizeBookingCategory,
  signTicketDownloadToken,
  verifyShortQrSignature,
  verifyTicketDownloadToken,
  mapBookingStatusForUI,
  mapPaymentStatusForUI,
} from '../utils/bookingState.ts';
import {
  createOrReuseRazorpayOrder,
  getCheckoutRuntimeConfig,
  initiateRefund,
  reconcileBookingPayment,
  verifyAndCaptureRazorpayPayment,
  writePaymentAuditLog,
} from '../services/paymentService.ts';
import {
  createCancellationRequest,
  evaluateProviderPaymentFlow,
  getAllCategoryCapabilities,
  recordBookingTransition,
} from '../services/bookingOrchestrator.ts';
import {
  generateReceiptPdfForBooking,
  issueTicketForConfirmedBooking,
  loadTicketRenderData,
  renderTicketPdfBuffer,
} from '../services/ticketService.ts';

export const paymentBookingRouter = express.Router();

const asyncHandler =
  (fn: (req: AuthRequest, res: Response, next: NextFunction) => Promise<void>) =>
  (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req as AuthRequest, res, next)).catch(next);
  };

const uuidParamSchema = z.object({ id: z.string().uuid() });
const bookingIdParamSchema = z.object({ bookingId: z.string().uuid() });

const passengerSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  passengerType: z.enum(['ADULT', 'CHILD', 'INFANT', 'SENIOR']).default('ADULT'),
  gender: z.string().trim().max(24).optional().default(''),
  age: z.number().int().min(0).max(120).optional(),
  dateOfBirth: z.string().trim().max(20).optional().default(''),
  email: z.string().trim().email().max(160).optional().or(z.literal('')).default(''),
  phone: z.string().trim().max(30).optional().default(''),
  nationality: z.string().trim().max(10).optional().default('IN'),
  idDocType: z.enum(['', 'PASSPORT', 'AADHAAR_MASKED', 'DRIVING_LICENSE', 'VOTER_ID']).optional().default(''),
  idDocLast4: z.string().trim().regex(/^[0-9A-Za-z]{0,4}$/).optional().default(''),
  seatPreference: z.string().trim().max(40).optional().default(''),
  mealPreference: z.string().trim().max(40).optional().default(''),
  baggageSelection: z.string().trim().max(60).optional().default(''),
});

const guestSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  isPrimaryGuest: z.boolean().optional().default(false),
  guestType: z.enum(['ADULT', 'CHILD']).optional().default('ADULT'),
  roomNumberLabel: z.string().trim().max(40).optional().default('Room 1'),
  roomCategory: z.string().trim().max(80).optional().default(''),
  email: z.string().trim().email().max(160).optional().or(z.literal('')).default(''),
  phone: z.string().trim().max(30).optional().default(''),
  specialRequests: z.string().trim().max(300).optional().default(''),
});

const createDraftSchema = z.object({
  category: z.string().trim().min(2).max(40),
  title: z.string().trim().min(2).max(160),
  subtitle: z.string().trim().max(240).optional().default(''),
  travelDate: z.string().trim().min(4).max(40),
  travelDateTime: z.string().trim().max(80).optional().default(''),
  travelers: z.number().int().min(1).max(20).default(1),
  baseAmountInr: z.number().positive().max(10_000_000),
  providerFeeInr: z.number().min(0).max(500_000).optional().default(0),
  providerName: z.string().trim().max(100).optional(),
  providerCode: z.string().trim().max(60).optional(),
  providerOfferId: z.string().trim().max(120).optional().default(''),
  providerCheckoutUrl: z.string().url().max(500).optional(),
  seatsOrRooms: z.string().trim().max(120).optional().default(''),
  cancellationPolicy: z.string().trim().max(600).optional().default('Standard provider cancellation and refund policies apply.'),
  customerName: z.string().trim().min(2).max(120).optional(),
  couponCode: z.string().trim().max(40).optional(),
  tripId: z.string().uuid().optional(),
  details: z.record(z.string(), z.string()).optional().default({}),
  passengers: z.array(passengerSchema).max(20).optional().default([]),
  guests: z.array(guestSchema).max(20).optional().default([]),
});

const checkoutVerifySchema = z.object({
  razorpayOrderId: z.string().trim().min(4).max(120),
  razorpayPaymentId: z.string().trim().min(4).max(120),
  razorpaySignature: z.string().trim().min(10).max(256),
});

const cancelRequestSchema = z.object({
  reason: z.string().trim().min(3).max(600),
});

const createCouponSchema = z.object({
  code: z.string().trim().min(3).max(32).transform((v) => v.toUpperCase()),
  title: z.string().trim().min(2).max(100),
  description: z.string().trim().max(240).optional().default(''),
  discountType: z.enum(['PERCENT', 'FIXED_INR']).default('PERCENT'),
  discountValue: z.number().positive().max(100_000),
  maxDiscountInr: z.number().positive().max(100_000).optional().nullable(),
  minOrderAmountInr: z.number().min(0).max(1_000_000).optional().default(0),
  applicableCategories: z.array(z.string().trim()).optional().default([]),
  maxUses: z.number().int().positive().max(1_000_000).optional().nullable(),
  validUntil: z.string().datetime().optional().nullable(),
});

// ---------- Public Runtime Checkout Config ----------
paymentBookingRouter.get(
  '/checkout/config',
  asyncHandler(async (_req, res) => {
    res.json({
      payment: getCheckoutRuntimeConfig(),
      categories: getAllCategoryCapabilities(),
    });
  })
);

// ---------- Create Server-Priced Draft Booking (All 8 Categories) ----------
paymentBookingRouter.post(
  '/checkout/draft',
  requireAuth,
  bookingPaymentLimiter,
  asyncHandler(async (req, res) => {
    const body = createDraftSchema.parse(req.body);
    const user = req.dbUser!;
    if (body.tripId) {
      const [ownedTrip] = await db
        .select({ id: trips.id })
        .from(trips)
        .where(and(eq(trips.id, body.tripId), eq(trips.userId, user.id)))
        .limit(1);
      if (!ownedTrip) {
        res.status(404).json({ error: 'Referenced trip not found or access denied.' });
        return;
      }
    }
    const category = normalizeBookingCategory(body.category);
    const capability = evaluateProviderPaymentFlow(category, body.providerCode);

    let couponRow = null;
    if (body.couponCode) {
      const [found] = await db
        .select()
        .from(coupons)
        .where(eq(coupons.code, body.couponCode.toUpperCase()))
        .limit(1);
      couponRow = found ?? null;
    }

    const pricing = calculateServerPricing({
      baseAmountInr: body.baseAmountInr,
      travelers: body.travelers,
      category,
      providerFeeInr: body.providerFeeInr,
      coupon: couponRow,
    });

    const reference = generateBookingReference(category);
    const quoteExpiresAt = new Date(Date.now() + 15 * 60 * 1000);
    const safeDetails: Record<string, string> = {
      ...body.details,
      providerCode: capability.providerCode,
      offerId: body.providerOfferId || '',
    };

    const [booking] = await db
      .insert(bookings)
      .values({
        reference,
        userId: user.id,
        tripId: body.tripId ?? null,
        type: category,
        title: body.title,
        subtitle: body.subtitle,
        travelDate: body.travelDate,
        travelDateTime: body.travelDateTime || body.travelDate,
        travelers: body.travelers,
        baseAmountInr: pricing.baseAmountInr.toFixed(2),
        taxAmountInr: pricing.taxAmountInr.toFixed(2),
        serviceFeeInr: pricing.serviceFeeInr.toFixed(2),
        providerFeeInr: pricing.providerFeeInr.toFixed(2),
        discountAmountInr: pricing.discountAmountInr.toFixed(2),
        couponCode: pricing.couponCode,
        totalAmountInr: pricing.totalAmountInr.toFixed(2),
        currency: 'INR',
        status: capability.paymentFlow === 'merchant_collect' ? 'AWAITING_PAYMENT' : 'DRAFT',
        paymentStatus: 'CREATED',
        ticketStatus: 'NOT_ISSUED',
        provider: body.providerName || capability.providerName,
        providerCheckoutUrl: body.providerCheckoutUrl ?? null,
        quoteExpiresAt,
        customerName: body.customerName || user.name || user.email.split('@')[0],
        seatsOrRooms: body.seatsOrRooms,
        cancellationPolicy: body.cancellationPolicy,
        providerPaymentFlow: capability.paymentFlow,
        priceSource: capability.configured ? 'live' : 'estimated',
        isDemo: !capability.configured,
        details: safeDetails,
      })
      .returning();

    await db.insert(bookingItems).values({
      bookingId: booking.id,
      itemType: category,
      title: body.title,
      quantity: body.travelers,
      unitPriceInr: (pricing.baseAmountInr / Math.max(1, body.travelers)).toFixed(2),
      taxesInr: pricing.taxAmountInr.toFixed(2),
      totalInr: pricing.totalAmountInr.toFixed(2),
      currency: 'INR',
    });

    if (body.passengers.length > 0) {
      await db.insert(bookingPassengers).values(
        body.passengers.map((p) => ({
          bookingId: booking.id,
          fullName: p.fullName,
          passengerType: p.passengerType,
          gender: p.gender,
          age: p.age ?? null,
          dateOfBirth: p.dateOfBirth,
          email: p.email,
          phone: p.phone,
          nationality: p.nationality,
          idDocType: p.idDocType,
          idDocLast4: p.idDocLast4,
          seatPreference: p.seatPreference,
          mealPreference: p.mealPreference,
          baggageSelection: p.baggageSelection,
        }))
      );
    }

    if (body.guests.length > 0) {
      await db.insert(bookingGuests).values(
        body.guests.map((g, idx) => ({
          bookingId: booking.id,
          fullName: g.fullName,
          isPrimaryGuest: g.isPrimaryGuest || idx === 0,
          guestType: g.guestType,
          roomNumberLabel: g.roomNumberLabel,
          roomCategory: g.roomCategory,
          email: g.email,
          phone: g.phone,
          specialRequests: g.specialRequests,
        }))
      );
    }

    await recordBookingTransition({
      bookingId: booking.id,
      fromStatus: 'NONE',
      toStatus: booking.status,
      actorUserId: user.id,
      source: 'user',
      reason: `Checkout draft created for ${category} (${capability.paymentFlow}).`,
    });

    res.status(201).json({
      bookingId: booking.id,
      reference: booking.reference,
      pricing,
      capability,
      checkoutPath: `/checkout/${booking.id}`,
    });
  })
);

// ---------- Fetch Full Checkout Summary ----------
paymentBookingRouter.get(
  '/checkout/:bookingId',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { bookingId } = bookingIdParamSchema.parse(req.params);
    const user = req.dbUser!;
    const [booking] = await db.select().from(bookings).where(eq(bookings.id, bookingId)).limit(1);
    if (!booking) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }
    const isAdmin = user.role === 'ADMIN' || user.role === 'SUPER_ADMIN';
    if (booking.userId !== user.id && !isAdmin) {
      res.status(403).json({ error: 'You do not have access to this checkout session.' });
      return;
    }

    const [passengers, guests, paymentRows] = await Promise.all([
      db.select().from(bookingPassengers).where(eq(bookingPassengers.bookingId, booking.id)),
      db.select().from(bookingGuests).where(eq(bookingGuests.bookingId, booking.id)),
      db.select().from(payments).where(eq(payments.bookingId, booking.id)).orderBy(desc(payments.createdAt)),
    ]);

    const category = normalizeBookingCategory(booking.type);
    const capability = evaluateProviderPaymentFlow(category, booking.details?.['providerCode']);
    const paymentConfig = getCheckoutRuntimeConfig();

    res.json({
      booking: {
        id: booking.id,
        reference: booking.reference,
        type: category,
        title: booking.title,
        subtitle: booking.subtitle,
        travelDate: booking.travelDate,
        travelDateTime: booking.travelDateTime || booking.travelDate,
        travelers: booking.travelers,
        customerName: booking.customerName,
        provider: booking.provider,
        providerCheckoutUrl: booking.providerCheckoutUrl,
        seatsOrRooms: booking.seatsOrRooms,
        cancellationPolicy: booking.cancellationPolicy,
        status: booking.status,
        paymentStatus: booking.paymentStatus,
        ticketStatus: booking.ticketStatus,
        quoteExpiresAt: booking.quoteExpiresAt,
        revalidatedAmountInr: booking.revalidatedAmountInr ? Number(booking.revalidatedAmountInr) : null,
        priceChangeApprovedAt: booking.priceChangeApprovedAt,
        termsAcceptedAt: booking.termsAcceptedAt,
        details: booking.details ?? {},
        pricing: {
          baseAmountInr: Number(booking.baseAmountInr || booking.totalAmountInr),
          taxAmountInr: Number(booking.taxAmountInr || 0),
          serviceFeeInr: Number(booking.serviceFeeInr || 0),
          providerFeeInr: Number(booking.providerFeeInr || 0),
          discountAmountInr: Number(booking.discountAmountInr || 0),
          couponCode: booking.couponCode,
          totalAmountInr: Number(booking.totalAmountInr),
          currency: booking.currency || 'INR',
        },
        priceChangePending: Boolean(
          booking.revalidatedAmountInr &&
            Number(booking.revalidatedAmountInr) !== Number(booking.totalAmountInr) &&
            !booking.priceChangeApprovedAt
        ),
      },
      passengers,
      guests,
      latestPayment: paymentRows[0]
        ? {
            id: paymentRows[0].id,
            paymentReference: paymentRows[0].paymentReference,
            providerOrderId: paymentRows[0].providerOrderId,
            providerPaymentId: paymentRows[0].providerPaymentId,
            status: paymentRows[0].status,
            amountInr: Number(paymentRows[0].amountInr),
            method: paymentRows[0].method,
            failureReason: paymentRows[0].failureReason,
          }
        : null,
      capability,
      paymentConfig,
    });
  })
);

// ---------- Update Travelers / Guests on Draft Booking ----------
paymentBookingRouter.put(
  '/checkout/:bookingId/travelers',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { bookingId } = bookingIdParamSchema.parse(req.params);
    const schema = z.object({
      passengers: z.array(passengerSchema).max(20).optional().default([]),
      guests: z.array(guestSchema).max(20).optional().default([]),
      seatsOrRooms: z.string().trim().max(120).optional(),
    });
    const body = schema.parse(req.body);
    const [booking] = await db.select().from(bookings).where(eq(bookings.id, bookingId)).limit(1);
    if (!booking) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }
    if (booking.userId !== req.dbUser!.id) {
      res.status(403).json({ error: 'Forbidden.' });
      return;
    }
    if (booking.paymentStatus === 'CAPTURED') {
      res.status(409).json({ error: 'Cannot edit travelers after payment has been captured.' });
      return;
    }

    if (body.passengers.length > 0) {
      await db.delete(bookingPassengers).where(eq(bookingPassengers.bookingId, booking.id));
      await db.insert(bookingPassengers).values(
        body.passengers.map((p) => ({
          bookingId: booking.id,
          fullName: p.fullName,
          passengerType: p.passengerType,
          gender: p.gender,
          age: p.age ?? null,
          dateOfBirth: p.dateOfBirth,
          email: p.email,
          phone: p.phone,
          nationality: p.nationality,
          idDocType: p.idDocType,
          idDocLast4: p.idDocLast4,
          seatPreference: p.seatPreference,
          mealPreference: p.mealPreference,
          baggageSelection: p.baggageSelection,
        }))
      );
    }
    if (body.guests.length > 0) {
      await db.delete(bookingGuests).where(eq(bookingGuests.bookingId, booking.id));
      await db.insert(bookingGuests).values(
        body.guests.map((g, idx) => ({
          bookingId: booking.id,
          fullName: g.fullName,
          isPrimaryGuest: g.isPrimaryGuest || idx === 0,
          guestType: g.guestType,
          roomNumberLabel: g.roomNumberLabel,
          roomCategory: g.roomCategory,
          email: g.email,
          phone: g.phone,
          specialRequests: g.specialRequests,
        }))
      );
    }
    if (body.seatsOrRooms !== undefined) {
      await db.update(bookings).set({ seatsOrRooms: body.seatsOrRooms, updatedAt: new Date() }).where(eq(bookings.id, booking.id));
    }

    res.json({ ok: true });
  })
);

// ---------- Apply Coupon Server-Side ----------
paymentBookingRouter.post(
  '/checkout/:bookingId/apply-coupon',
  requireAuth,
  bookingPaymentLimiter,
  asyncHandler(async (req, res) => {
    const { bookingId } = bookingIdParamSchema.parse(req.params);
    const { code } = z.object({ code: z.string().trim().max(40) }).parse(req.body);
    const [booking] = await db.select().from(bookings).where(eq(bookings.id, bookingId)).limit(1);
    if (!booking) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }
    if (booking.userId !== req.dbUser!.id) {
      res.status(403).json({ error: 'Forbidden.' });
      return;
    }
    if (booking.paymentStatus === 'CAPTURED') {
      res.status(409).json({ error: 'Coupon cannot be changed after payment.' });
      return;
    }

    const normalized = code.toUpperCase();
    let couponRow = null;
    if (normalized) {
      const [found] = await db.select().from(coupons).where(eq(coupons.code, normalized)).limit(1);
      if (!found) {
        res.status(404).json({ error: `Coupon code "${normalized}" was not found.` });
        return;
      }
      couponRow = found;
    }

    const category = normalizeBookingCategory(booking.type);
    const baseAmt = Number(booking.baseAmountInr || 0) > 0 ? Number(booking.baseAmountInr) : Number(booking.totalAmountInr);
    const pricing = calculateServerPricing({
      baseAmountInr: baseAmt,
      travelers: booking.travelers,
      category,
      providerFeeInr: Number(booking.providerFeeInr || 0),
      coupon: couponRow,
    });

    if (couponRow && pricing.couponError) {
      res.status(400).json({ error: pricing.couponError });
      return;
    }

    await db
      .update(bookings)
      .set({
        couponCode: pricing.couponCode,
        discountAmountInr: pricing.discountAmountInr.toFixed(2),
        taxAmountInr: pricing.taxAmountInr.toFixed(2),
        serviceFeeInr: pricing.serviceFeeInr.toFixed(2),
        totalAmountInr: pricing.totalAmountInr.toFixed(2),
        updatedAt: new Date(),
      })
      .where(eq(bookings.id, booking.id));

    res.json({ ok: true, pricing });
  })
);

// ---------- Revalidate Price & Extend Quote Window ----------
paymentBookingRouter.post(
  '/checkout/:bookingId/revalidate',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { bookingId } = bookingIdParamSchema.parse(req.params);
    const [booking] = await db.select().from(bookings).where(eq(bookings.id, bookingId)).limit(1);
    if (!booking || booking.userId !== req.dbUser!.id) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }
    const category = normalizeBookingCategory(booking.type);
    const capability = evaluateProviderPaymentFlow(category, booking.details?.['providerCode']);
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
    await db
      .update(bookings)
      .set({
        revalidatedAt: new Date(),
        quoteExpiresAt: expiresAt,
        revalidatedAmountInr: booking.totalAmountInr,
        providerPaymentFlow: capability.paymentFlow,
        updatedAt: new Date(),
      })
      .where(eq(bookings.id, booking.id));

    res.json({
      ok: true,
      quoteExpiresAt: expiresAt.toISOString(),
      totalAmountInr: Number(booking.totalAmountInr),
      priceChanged: false,
      capability,
    });
  })
);

// ---------- Approve Price Change Before Payment ----------
paymentBookingRouter.post(
  '/checkout/:bookingId/approve-price',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { bookingId } = bookingIdParamSchema.parse(req.params);
    const [booking] = await db.select().from(bookings).where(eq(bookings.id, bookingId)).limit(1);
    if (!booking || booking.userId !== req.dbUser!.id) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }
    const newTotal = booking.revalidatedAmountInr ?? booking.totalAmountInr;
    await db
      .update(bookings)
      .set({
        totalAmountInr: newTotal,
        priceChangeApprovedAt: new Date(),
        userConfirmedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(bookings.id, booking.id));
    res.json({ ok: true, approvedAmountInr: Number(newTotal) });
  })
);

// ---------- Initiate Razorpay Standard Checkout Order ----------
paymentBookingRouter.post(
  '/checkout/:bookingId/pay',
  requireAuth,
  bookingPaymentLimiter,
  asyncHandler(async (req, res) => {
    const { bookingId } = bookingIdParamSchema.parse(req.params);
    const body = z.object({ termsAccepted: z.boolean().optional().default(false) }).parse(req.body ?? {});
    const result = await createOrReuseRazorpayOrder({
      bookingId,
      userId: req.dbUser!.id,
      userRole: req.dbUser!.role,
      idempotencyKey: req.header('Idempotency-Key') ?? undefined,
      termsAccepted: body.termsAccepted,
    });
    if (!result.ok) {
      res.status(result.httpStatus).json({ code: result.code, error: result.error });
      return;
    }
    res.status(result.reused ? 200 : 201).json(result);
  })
);

// ---------- Verify Payment Signature & Trigger Orchestration ----------
paymentBookingRouter.post(
  '/checkout/:bookingId/verify-payment',
  requireAuth,
  bookingPaymentLimiter,
  asyncHandler(async (req, res) => {
    const body = checkoutVerifySchema.parse(req.body);
    const result = await verifyAndCaptureRazorpayPayment({
      orderId: body.razorpayOrderId,
      paymentId: body.razorpayPaymentId,
      signature: body.razorpaySignature,
      userId: req.dbUser!.id,
      userRole: req.dbUser!.role,
    });
    if (!result.ok) {
      res.status(result.httpStatus).json({ code: result.code, error: result.error });
      return;
    }
    res.json(result);
  })
);

// ---------- Reconcile Delayed / Interrupted Payment ----------
paymentBookingRouter.post(
  '/checkout/:bookingId/reconcile',
  requireAuth,
  bookingPaymentLimiter,
  asyncHandler(async (req, res) => {
    const { bookingId } = bookingIdParamSchema.parse(req.params);
    const [booking] = await db.select().from(bookings).where(eq(bookings.id, bookingId)).limit(1);
    if (!booking || (booking.userId !== req.dbUser!.id && req.dbUser!.role !== 'ADMIN' && req.dbUser!.role !== 'SUPER_ADMIN')) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }
    const result = await reconcileBookingPayment(bookingId);
    res.json(result);
  })
);

// ---------- My Bookings Dashboard (with 7 tabs support) ----------
paymentBookingRouter.get(
  '/bookings/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = req.dbUser!;
    const tab = String(req.query['tab'] ?? 'all').toLowerCase();

    const rows = await db
      .select()
      .from(bookings)
      .where(eq(bookings.userId, user.id))
      .orderBy(desc(bookings.createdAt))
      .limit(200);

    const bookingIds = rows.map((r) => r.id);
    const [ticketRows, refundRows, paymentRows] = bookingIds.length
      ? await Promise.all([
          db.select().from(tickets).where(inArray(tickets.bookingId, bookingIds)),
          db.select().from(refunds).where(inArray(refunds.bookingId, bookingIds)),
          db.select().from(payments).where(inArray(payments.bookingId, bookingIds)).orderBy(desc(payments.createdAt)),
        ])
      : [[], [], []];

    const todayIso = new Date().toISOString().slice(0, 10);

    const enriched = rows.map((b) => {
      const bTicket = ticketRows.find((t) => t.bookingId === b.id && t.status === 'ISSUED') ?? null;
      const bRefunds = refundRows.filter((r) => r.bookingId === b.id);
      const bPayment = paymentRows.find((p) => p.bookingId === b.id) ?? null;
      return {
        id: b.id,
        reference: b.reference,
        type: normalizeBookingCategory(b.type),
        title: b.title,
        subtitle: b.subtitle,
        travelDate: b.travelDate,
        travelDateTime: b.travelDateTime || b.travelDate,
        travelers: b.travelers,
        provider: b.provider,
        totalAmountInr: Number(b.totalAmountInr),
        currency: b.currency || 'INR',
        status: b.status,
        uiStatus: mapBookingStatusForUI(b.status),
        paymentStatus: b.paymentStatus,
        ticketStatus: b.ticketStatus,
        providerPaymentFlow: b.providerPaymentFlow,
        isDemo: b.isDemo,
        hasTicket: Boolean(bTicket),
        ticketCode: bTicket?.ticketCode ?? null,
        ticketIssuerType: bTicket?.issuerType ?? null,
        hasReceipt: Boolean(bPayment && bPayment.status !== 'CREATED'),
        refundCount: bRefunds.length,
        refundedAmountInr: bRefunds.reduce((s, r) => s + Number(r.amountInr || 0), 0),
        createdAt: b.createdAt.toISOString(),
      };
    });

    const filtered = enriched.filter((b) => {
      if (tab === 'upcoming') return b.travelDate >= todayIso && !['CANCELLED', 'REFUNDED', 'BOOKING_FAILED', 'FAILED'].includes(b.status);
      if (tab === 'confirmed') return ['CONFIRMED', 'TICKET_PENDING', 'TICKET_ISSUED'].includes(b.status);
      if (tab === 'pending') return ['DRAFT', 'AVAILABILITY_CHECK', 'QUOTED', 'PRICE_REVALIDATION', 'AWAITING_USER_CONFIRMATION', 'AWAITING_PAYMENT', 'PAYMENT_PENDING', 'PAYMENT_CONFIRMED', 'BOOKING_IN_PROGRESS', 'BOOKING_PENDING', 'CANCELLATION_PENDING', 'CANCEL_REQUESTED'].includes(b.status);
      if (tab === 'cancelled') return ['CANCELLED', 'BOOKING_FAILED', 'FAILED'].includes(b.status);
      if (tab === 'completed') return b.travelDate < todayIso && ['CONFIRMED', 'TICKET_ISSUED'].includes(b.status);
      if (tab === 'refunds') return b.refundCount > 0 || ['REFUND_PENDING', 'REFUNDED'].includes(b.status);
      return true;
    });

    res.json({
      bookings: filtered,
      counts: {
        all: enriched.length,
        upcoming: enriched.filter((b) => b.travelDate >= todayIso && !['CANCELLED', 'REFUNDED', 'BOOKING_FAILED', 'FAILED'].includes(b.status)).length,
        confirmed: enriched.filter((b) => ['CONFIRMED', 'TICKET_PENDING', 'TICKET_ISSUED'].includes(b.status)).length,
        pending: enriched.filter((b) => ['DRAFT', 'AVAILABILITY_CHECK', 'QUOTED', 'PRICE_REVALIDATION', 'AWAITING_USER_CONFIRMATION', 'AWAITING_PAYMENT', 'PAYMENT_PENDING', 'PAYMENT_CONFIRMED', 'BOOKING_IN_PROGRESS', 'BOOKING_PENDING', 'CANCELLATION_PENDING', 'CANCEL_REQUESTED'].includes(b.status)).length,
        cancelled: enriched.filter((b) => ['CANCELLED', 'BOOKING_FAILED', 'FAILED'].includes(b.status)).length,
        completed: enriched.filter((b) => b.travelDate < todayIso && ['CONFIRMED', 'TICKET_ISSUED'].includes(b.status)).length,
        refunds: enriched.filter((b) => b.refundCount > 0 || ['REFUND_PENDING', 'REFUNDED'].includes(b.status)).length,
      },
    });
  })
);

// ---------- Full Booking Detail & Timeline ----------
paymentBookingRouter.get(
  '/bookings/:id/details',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { id } = uuidParamSchema.parse(req.params);
    const user = req.dbUser!;
    const [booking] = await db.select().from(bookings).where(eq(bookings.id, id)).limit(1);
    if (!booking) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }
    const isAdmin = user.role === 'ADMIN' || user.role === 'SUPER_ADMIN';
    if (booking.userId !== user.id && !isAdmin) {
      res.status(403).json({ error: 'Forbidden.' });
      return;
    }

    const [history, passengers, guests, paymentRows, refundRows, pbRows, ticketRows, docRows, cancelRows, invoiceRows] =
      await Promise.all([
        db.select().from(bookingStatusHistory).where(eq(bookingStatusHistory.bookingId, id)).orderBy(desc(bookingStatusHistory.createdAt)),
        db.select().from(bookingPassengers).where(eq(bookingPassengers.bookingId, id)),
        db.select().from(bookingGuests).where(eq(bookingGuests.bookingId, id)),
        db.select().from(payments).where(eq(payments.bookingId, id)).orderBy(desc(payments.createdAt)),
        db.select().from(refunds).where(eq(refunds.bookingId, id)).orderBy(desc(refunds.createdAt)),
        db.select().from(providerBookings).where(eq(providerBookings.bookingId, id)).orderBy(desc(providerBookings.updatedAt)),
        db.select().from(tickets).where(eq(tickets.bookingId, id)).orderBy(desc(tickets.issuedAt)),
        db.select().from(bookingDocuments).where(eq(bookingDocuments.bookingId, id)).orderBy(desc(bookingDocuments.createdAt)),
        db.select().from(cancellationRequests).where(eq(cancellationRequests.bookingId, id)).orderBy(desc(cancellationRequests.createdAt)),
        db.select().from(invoices).where(eq(invoices.bookingId, id)).orderBy(desc(invoices.issuedAt)),
      ]);

    res.json({
      booking: {
        ...booking,
        type: normalizeBookingCategory(booking.type),
        totalAmountInr: Number(booking.totalAmountInr),
        baseAmountInr: Number(booking.baseAmountInr || booking.totalAmountInr),
        taxAmountInr: Number(booking.taxAmountInr || 0),
        serviceFeeInr: Number(booking.serviceFeeInr || 0),
        providerFeeInr: Number(booking.providerFeeInr || 0),
        discountAmountInr: Number(booking.discountAmountInr || 0),
      },
      history,
      passengers,
      guests,
      payments: paymentRows.map((p) => ({
        ...p,
        amountInr: Number(p.amountInr),
        refundedAmountInr: Number(p.refundedAmountInr || 0),
      })),
      refunds: refundRows.map((r) => ({
        ...r,
        amountInr: Number(r.amountInr),
        cancellationFeeInr: Number(r.cancellationFeeInr || 0),
      })),
      providerBookings: pbRows,
      tickets: ticketRows,
      documents: docRows,
      cancellationRequests: cancelRows.map((c) => ({
        ...c,
        cancellationFeeInr: Number(c.cancellationFeeInr),
        refundableAmountInr: Number(c.refundableAmountInr),
      })),
      invoices: invoiceRows,
    });
  })
);

// ---------- Cancellation & Refund Request ----------
paymentBookingRouter.post(
  '/bookings/:id/cancel-request',
  requireAuth,
  bookingPaymentLimiter,
  asyncHandler(async (req, res) => {
    const { id } = uuidParamSchema.parse(req.params);
    const body = cancelRequestSchema.parse(req.body);
    const result = await createCancellationRequest({
      bookingId: id,
      userId: req.dbUser!.id,
      reason: body.reason,
    });
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.status(201).json(result);
  })
);

// ---------- Short-Lived Signed PDF Download URLs ----------
paymentBookingRouter.get(
  '/bookings/:id/ticket/download-url',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { id } = uuidParamSchema.parse(req.params);
    const [booking] = await db.select().from(bookings).where(eq(bookings.id, id)).limit(1);
    if (!booking) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }
    const isAdmin = req.dbUser!.role === 'ADMIN' || req.dbUser!.role === 'SUPER_ADMIN';
    if (booking.userId !== req.dbUser!.id && !isAdmin) {
      res.status(403).json({ error: 'Forbidden.' });
      return;
    }
    const [ticket] = await db
      .select()
      .from(tickets)
      .where(and(eq(tickets.bookingId, id), eq(tickets.status, 'ISSUED')))
      .limit(1);
    if (!ticket) {
      res.status(404).json({ error: 'No verified ticket or voucher has been issued for this booking yet.' });
      return;
    }
    const signed = signTicketDownloadToken({ bookingId: id, userId: req.dbUser!.id, docType: 'ticket', ttlSeconds: 300 });
    res.json({
      downloadUrl: `/api/tickets/download?token=${encodeURIComponent(signed.token)}`,
      expiresAt: signed.expiresAt,
      ticketCode: ticket.ticketCode,
      issuerType: ticket.issuerType,
    });
  })
);

paymentBookingRouter.get(
  '/bookings/:id/receipt/download-url',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { id } = uuidParamSchema.parse(req.params);
    const [booking] = await db.select().from(bookings).where(eq(bookings.id, id)).limit(1);
    if (!booking) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }
    const isAdmin = req.dbUser!.role === 'ADMIN' || req.dbUser!.role === 'SUPER_ADMIN';
    if (booking.userId !== req.dbUser!.id && !isAdmin) {
      res.status(403).json({ error: 'Forbidden.' });
      return;
    }
    const signed = signTicketDownloadToken({ bookingId: id, userId: req.dbUser!.id, docType: 'receipt', ttlSeconds: 300 });
    res.json({
      downloadUrl: `/api/tickets/download?token=${encodeURIComponent(signed.token)}`,
      expiresAt: signed.expiresAt,
    });
  })
);

// ---------- Stream Signed PDF Ticket / Voucher / Receipt ----------
paymentBookingRouter.get(
  '/tickets/download',
  asyncHandler(async (req, res) => {
    const token = String(req.query['token'] ?? '');
    const check = verifyTicketDownloadToken(token);
    if (!check.ok) {
      res.status(401).json({ error: check.error });
      return;
    }

    if (check.payload.docType === 'receipt') {
      const receipt = await generateReceiptPdfForBooking(check.payload.bookingId);
      if (!receipt) {
        res.status(404).json({ error: 'Receipt not available yet.' });
        return;
      }
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${receipt.filename}"`);
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Content-SHA256', receipt.sha256Hash);
      res.send(receipt.buffer);
      return;
    }

    const data = await loadTicketRenderData(check.payload.bookingId);
    if (!data) {
      res.status(404).json({ error: 'Ticket document not found.' });
      return;
    }
    const pdf = await renderTicketPdfBuffer(data);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${pdf.filename}"`);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-SHA256', pdf.sha256Hash);
    res.send(pdf.buffer);
  })
);

// ---------- Public PII-Free Ticket Authenticity Verification ----------
paymentBookingRouter.get(
  '/tickets/verify/:code',
  asyncHandler(async (req, res) => {
    const code = String(req.params['code'] ?? '').trim().toUpperCase();
    const sig = String(req.query['sig'] ?? '').trim();
    if (!code || code.length > 40) {
      res.status(400).json({ valid: false, error: 'Invalid ticket code format.' });
      return;
    }

    const [ticket] = await db.select().from(tickets).where(eq(tickets.ticketCode, code)).limit(1);
    if (!ticket) {
      res.status(404).json({
        valid: false,
        ticketCode: code,
        message: 'No issued TripMate ticket or voucher matches this verification code.',
      });
      return;
    }

    const sigOk = sig ? verifyShortQrSignature(code, sig) : null;
    const [booking] = await db
      .select({
        reference: bookings.reference,
        type: bookings.type,
        status: bookings.status,
        travelDate: bookings.travelDate,
        provider: bookings.provider,
      })
      .from(bookings)
      .where(eq(bookings.id, ticket.bookingId))
      .limit(1);

    const meta = (ticket.metadata ?? {}) as Record<string, unknown>;
    const rawVer = Number(meta['versionNumber']);
    const versionNumber = Number.isFinite(rawVer) && rawVer >= 1 ? Math.floor(rawVer) : 1;
    const isSuperseded = ticket.status === 'SUPERSEDED';

    // STRICTLY NO passenger names, emails, phones, or IDs returned on public verification endpoint
    res.json({
      valid: ticket.status === 'ISSUED' && sigOk !== false,
      ticketCode: ticket.ticketCode,
      versionNumber,
      isSuperseded,
      supersededByTicketCode:
        typeof meta['supersededByTicketCode'] === 'string' ? meta['supersededByTicketCode'] : null,
      reissueReason: typeof meta['reissueReason'] === 'string' ? meta['reissueReason'] : null,
      voidedAt: ticket.voidedAt ? ticket.voidedAt.toISOString() : null,
      documentKind: ticket.documentKind,
      issuerType: ticket.issuerType,
      status: ticket.status,
      signatureChecked: sig ? (sigOk ? 'VALID' : 'INVALID') : 'NOT_PROVIDED',
      issuedAt: ticket.issuedAt.toISOString(),
      bookingReference: booking?.reference ?? null,
      category: booking?.type ?? null,
      bookingStatus: booking?.status ?? null,
      travelDate: booking?.travelDate ?? null,
      provider: booking?.provider ?? null,
    });
  })
);

// ---------- Admin Commerce & Operations Dashboard ----------
paymentBookingRouter.get(
  '/admin/commerce/overview',
  requireAuth,
  requireAdmin,
  asyncHandler(async (_req, res) => {
    const [allBookings, allPayments, allRefunds, allCancelReqs, allRecovery, allAudit, allCoupons] = await Promise.all([
      db.select().from(bookings).orderBy(desc(bookings.createdAt)).limit(200),
      db.select().from(payments).orderBy(desc(payments.createdAt)).limit(200),
      db.select().from(refunds).orderBy(desc(refunds.createdAt)).limit(200),
      db.select().from(cancellationRequests).orderBy(desc(cancellationRequests.createdAt)).limit(100),
      db.select().from(bookingRecoveryJobs).orderBy(desc(bookingRecoveryJobs.updatedAt)).limit(100),
      db.select().from(paymentAuditLogs).orderBy(desc(paymentAuditLogs.createdAt)).limit(100),
      db.select().from(coupons).orderBy(desc(coupons.createdAt)).limit(50),
    ]);

    const capturedTotalInr = allPayments
      .filter((p) => ['CAPTURED', 'PARTIALLY_REFUNDED', 'REFUNDED'].includes(p.status))
      .reduce((sum, p) => sum + Number(p.amountInr || 0), 0);
    const refundedTotalInr = allRefunds
      .filter((r) => r.status === 'PROCESSED' || r.status === 'PENDING')
      .reduce((sum, r) => sum + Number(r.amountInr || 0), 0);

    res.json({
      paymentConfig: getCheckoutRuntimeConfig(),
      categories: getAllCategoryCapabilities(),
      metrics: {
        totalBookings: allBookings.length,
        confirmedBookings: allBookings.filter((b) => ['CONFIRMED', 'TICKET_PENDING', 'TICKET_ISSUED'].includes(b.status)).length,
        failedBookings: allBookings.filter((b) => ['BOOKING_FAILED', 'FAILED'].includes(b.status)).length,
        capturedTotalInr: Math.round(capturedTotalInr * 100) / 100,
        refundedTotalInr: Math.round(refundedTotalInr * 100) / 100,
        pendingCancellations: allCancelReqs.filter((c) => c.stage === 'REQUESTED' || c.stage === 'PROVIDER_CONFIRMED').length,
        recoveryQueueCount: allRecovery.filter((j) => j.status === 'PENDING' || j.status === 'NEEDS_MANUAL_REVIEW').length,
      },
      bookings: allBookings.slice(0, 100).map((b) => ({
        id: b.id,
        reference: b.reference,
        type: normalizeBookingCategory(b.type),
        title: b.title,
        customerName: b.customerName,
        provider: b.provider,
        totalAmountInr: Number(b.totalAmountInr),
        status: b.status,
        uiStatus: mapBookingStatusForUI(b.status),
        paymentStatus: b.paymentStatus,
        ticketStatus: b.ticketStatus,
        isDemo: b.isDemo,
        createdAt: b.createdAt.toISOString(),
      })),
      payments: allPayments.slice(0, 100).map((p) => ({
        id: p.id,
        bookingId: p.bookingId,
        bookingRef: p.bookingRef,
        paymentReference: p.paymentReference,
        providerOrderId: p.providerOrderId,
        providerPaymentId: p.providerPaymentId,
        customerName: p.customerName,
        method: p.method,
        amountInr: Number(p.amountInr),
        refundedAmountInr: Number(p.refundedAmountInr || 0),
        status: p.status,
        uiStatus: mapPaymentStatusForUI(p.status),
        failureReason: p.failureReason,
        createdAt: p.createdAt.toISOString(),
      })),
      refunds: allRefunds.slice(0, 100).map((r) => ({
        ...r,
        amountInr: Number(r.amountInr),
        cancellationFeeInr: Number(r.cancellationFeeInr || 0),
      })),
      cancellationRequests: allCancelReqs.map((c) => ({
        ...c,
        cancellationFeeInr: Number(c.cancellationFeeInr),
        refundableAmountInr: Number(c.refundableAmountInr),
      })),
      recoveryJobs: allRecovery,
      auditLogs: allAudit,
      coupons: allCoupons,
    });
  })
);

paymentBookingRouter.post(
  '/admin/commerce/payments/:id/refund',
  requireAuth,
  requireAdmin,
  asyncHandler(async (req, res) => {
    const { id } = uuidParamSchema.parse(req.params);
    const body = z
      .object({
        requestedRefundInr: z.number().positive().optional(),
        cancellationFeeInr: z.number().min(0).optional().default(0),
        reason: z.string().trim().min(3).max(400),
        providerCancellationRef: z.string().trim().max(120).optional(),
        adminOverrideForFailedBooking: z.boolean().optional().default(false),
      })
      .parse(req.body);

    const result = await initiateRefund({
      paymentId: id,
      actorUserId: req.dbUser!.id,
      actorRole: req.dbUser!.role,
      ...body,
    });
    if (!result.ok) {
      res.status(result.httpStatus).json({ code: result.code, error: result.error });
      return;
    }
    res.json(result);
  })
);

paymentBookingRouter.post(
  '/admin/commerce/bookings/:id/retry-ticket',
  requireAuth,
  requireAdmin,
  asyncHandler(async (req, res) => {
    const { id } = uuidParamSchema.parse(req.params);
    const result = await issueTicketForConfirmedBooking(id);
    if (!result.ok) {
      res.status(409).json({ error: result.error });
      return;
    }
    await writePaymentAuditLog({
      bookingId: id,
      actorUserId: req.dbUser!.id,
      actorRole: req.dbUser!.role,
      eventType: 'ADMIN_RETRY_TICKET',
      message: `Ticket ${result.ticketCode} issued (${result.issuerType}).`,
    });
    res.json(result);
  })
);

paymentBookingRouter.post(
  '/admin/commerce/bookings/:id/reconcile',
  requireAuth,
  requireAdmin,
  asyncHandler(async (req, res) => {
    const { id } = uuidParamSchema.parse(req.params);
    const result = await reconcileBookingPayment(id);
    res.json(result);
  })
);

paymentBookingRouter.post(
  '/admin/commerce/cancellations/:id/confirm-provider',
  requireAuth,
  requireAdmin,
  asyncHandler(async (req, res) => {
    const { id } = uuidParamSchema.parse(req.params);
    const body = z
      .object({
        providerCancellationRef: z.string().trim().min(2).max(120),
        cancellationFeeInr: z.number().min(0).optional().default(0),
        notes: z.string().trim().max(400).optional().default(''),
      })
      .parse(req.body);

    const [reqRow] = await db.select().from(cancellationRequests).where(eq(cancellationRequests.id, id)).limit(1);
    if (!reqRow) {
      res.status(404).json({ error: 'Cancellation request not found.' });
      return;
    }
    const [booking] = await db.select().from(bookings).where(eq(bookings.id, reqRow.bookingId)).limit(1);
    const refundable = Math.max(0, Number(booking?.totalAmountInr ?? 0) - body.cancellationFeeInr);

    await db
      .update(cancellationRequests)
      .set({
        stage: 'PROVIDER_CONFIRMED',
        providerCancellationRef: body.providerCancellationRef,
        cancellationFeeInr: body.cancellationFeeInr.toFixed(2),
        refundableAmountInr: refundable.toFixed(2),
        providerConfirmedAt: new Date(),
        reviewedByUserId: req.dbUser!.id,
        notes: body.notes,
        updatedAt: new Date(),
      })
      .where(eq(cancellationRequests.id, id));

    await db
      .update(bookings)
      .set({ status: 'CANCELLED', updatedAt: new Date() })
      .where(eq(bookings.id, reqRow.bookingId));

    res.json({ ok: true, stage: 'PROVIDER_CONFIRMED', refundableAmountInr: refundable });
  })
);

paymentBookingRouter.get(
  '/admin/commerce/coupons',
  requireAuth,
  requireAdmin,
  asyncHandler(async (_req, res) => {
    const rows = await db.select().from(coupons).orderBy(desc(coupons.createdAt)).limit(100);
    res.json({ coupons: rows });
  })
);

paymentBookingRouter.post(
  '/admin/commerce/coupons',
  requireAuth,
  requireAdmin,
  asyncHandler(async (req, res) => {
    const body = createCouponSchema.parse(req.body);
    const [created] = await db
      .insert(coupons)
      .values({
        code: body.code,
        title: body.title,
        description: body.description,
        discountType: body.discountType,
        discountValue: body.discountValue.toFixed(2),
        maxDiscountInr: body.maxDiscountInr != null ? body.maxDiscountInr.toFixed(2) : null,
        minOrderAmountInr: body.minOrderAmountInr.toFixed(2),
        applicableCategories: body.applicableCategories,
        maxUses: body.maxUses ?? null,
        validUntil: body.validUntil ? new Date(body.validUntil) : null,
        isActive: true,
      })
      .returning();
    res.status(201).json({ coupon: created });
  })
);
