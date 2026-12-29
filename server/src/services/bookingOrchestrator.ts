import crypto from 'node:crypto';
import { eq, desc, and, lte } from 'drizzle-orm';
import { db } from '../../../src/db/index.ts';
import {
  bookings,
  bookingStatusHistory,
  providerBookings,
  cancellationRequests,
  bookingRecoveryJobs,
  notifications,
  paymentAuditLogs,
} from '../../../src/db/schema.ts';
import {
  getAdapterByCode,
  duffelFlightsAdapter,
  amadeusFlightsAdapter,
  bookingComAdapter,
  viatorAdapter,
  irctcTiesEnquiryAdapter,
  railBookingAdapter,
  busPartnerAdapter,
  redBusPartnerAdapter,
  abhiBusPartnerAdapter,
  ferryPartnerAdapter,
  carRentalPartnerAdapter,
  taxiPartnerAdapter,
} from '../providers/index.ts';
import {
  canTransitionBooking,
  normalizeBookingCategory,
  type BookingCategory,
} from '../utils/bookingState.ts';
import { issueTicketForConfirmedBooking } from './ticketService.ts';

export type ProviderPaymentFlow = 'merchant_collect' | 'provider_redirect' | 'unavailable';

export interface ProviderCapabilityEvaluation {
  category: BookingCategory;
  providerCode: string;
  providerName: string;
  configured: boolean;
  supportsDirectBooking: boolean;
  supportsHold: boolean;
  supportsCancellation: boolean;
  paymentFlow: ProviderPaymentFlow;
  requiresPartnerApproval: boolean;
  reason: string;
  handoffNotice?: string;
}

const CATEGORY_DEFAULT_ADAPTERS: Record<BookingCategory, Array<{ code: string; name: string; requiresApproval: boolean }>> = {
  Flight: [
    { code: duffelFlightsAdapter.code, name: duffelFlightsAdapter.name, requiresApproval: false },
    { code: amadeusFlightsAdapter.code, name: amadeusFlightsAdapter.name, requiresApproval: false },
  ],
  Train: [
    { code: railBookingAdapter.code, name: railBookingAdapter.name, requiresApproval: true },
    { code: irctcTiesEnquiryAdapter.code, name: irctcTiesEnquiryAdapter.name, requiresApproval: true },
  ],
  Bus: [
    { code: redBusPartnerAdapter.code, name: redBusPartnerAdapter.name, requiresApproval: true },
    { code: abhiBusPartnerAdapter.code, name: abhiBusPartnerAdapter.name, requiresApproval: true },
    { code: busPartnerAdapter.code, name: busPartnerAdapter.name, requiresApproval: true },
  ],
  Hotel: [
    { code: bookingComAdapter.code, name: bookingComAdapter.name, requiresApproval: false },
  ],
  Resort: [
    { code: bookingComAdapter.code, name: bookingComAdapter.name, requiresApproval: false },
  ],
  Homestay: [
    { code: bookingComAdapter.code, name: bookingComAdapter.name, requiresApproval: false },
  ],
  Ferry: [
    { code: ferryPartnerAdapter.code, name: ferryPartnerAdapter.name, requiresApproval: true },
  ],
  Cruise: [
    { code: ferryPartnerAdapter.code, name: ferryPartnerAdapter.name, requiresApproval: true },
  ],
  'Car Rental': [
    { code: carRentalPartnerAdapter.code, name: carRentalPartnerAdapter.name, requiresApproval: true },
  ],
  Taxi: [
    { code: taxiPartnerAdapter.code, name: taxiPartnerAdapter.name, requiresApproval: true },
  ],
  'Tour Package': [
    { code: viatorAdapter.code, name: viatorAdapter.name, requiresApproval: true },
  ],
  Activity: [
    { code: viatorAdapter.code, name: viatorAdapter.name, requiresApproval: false },
  ],
};

/**
 * Evaluates whether TripMate AI is genuinely allowed to collect payment via
 * Razorpay for the given category/provider.
 *
 * CRITICAL HONESTY RULE:
 * - Never allow merchant Razorpay payment capture when the underlying booking
 *   provider is unconfigured, enquiry-only (e.g. IRCTC TIES v2.1), or does not
 *   support authorized agency booking APIs.
 */
export function evaluateProviderPaymentFlow(
  rawCategory: string,
  requestedProviderCode?: string | null
): ProviderCapabilityEvaluation {
  const category = normalizeBookingCategory(rawCategory);
  const candidates = CATEGORY_DEFAULT_ADAPTERS[category] ?? [];

  let chosen = requestedProviderCode
    ? candidates.find((c) => c.code === requestedProviderCode.trim().toLowerCase())
    : undefined;

  if (!chosen) {
    // Pick the first configured direct-booking candidate if any exists
    chosen = candidates.find((c) => {
      const a = getAdapterByCode(c.code);
      return a?.isConfigured() && a.supportsDirectBooking;
    }) ?? candidates[0];
  }

  if (!chosen) {
    return {
      category,
      providerCode: 'unavailable',
      providerName: `${category} Provider`,
      configured: false,
      supportsDirectBooking: false,
      supportsHold: false,
      supportsCancellation: false,
      paymentFlow: 'unavailable',
      requiresPartnerApproval: true,
      reason: `No authorized ${category.toLowerCase()} booking provider is connected yet.`,
    };
  }

  const adapter = getAdapterByCode(chosen.code);
  const configured = adapter?.isConfigured() ?? false;
  const supportsDirectBooking = adapter?.supportsDirectBooking ?? false;
  const supportsCancellation = adapter?.supportsCancellation ?? false;

  if (!configured) {
    return {
      category,
      providerCode: chosen.code,
      providerName: chosen.name,
      configured: false,
      supportsDirectBooking,
      supportsHold: false,
      supportsCancellation,
      paymentFlow: 'unavailable',
      requiresPartnerApproval: chosen.requiresApproval,
      reason: chosen.requiresApproval
        ? `${chosen.name} is not connected and requires authorized partner approval before live booking or payment collection.`
        : `${chosen.name}${/\bAPI$/i.test(chosen.name) ? '' : ' API'} credentials are not configured on the server. Payment collection is disabled to prevent unfulfilled charges.`,
      handoffNotice: category === 'Train'
        ? 'IRCTC TIES is enquiry-only. Complete official train ticket bookings directly on IRCTC or an authorized partner.'
        : 'You can save this booking draft and complete payment once an authorized provider is connected or via an official provider handoff link.',
    };
  }

  if (!supportsDirectBooking) {
    return {
      category,
      providerCode: chosen.code,
      providerName: chosen.name,
      configured: true,
      supportsDirectBooking: false,
      supportsHold: false,
      supportsCancellation,
      paymentFlow: 'provider_redirect',
      requiresPartnerApproval: chosen.requiresApproval,
      reason: `${chosen.name} is configured for search/enquiry or external checkout redirect only. Complete payment directly on the provider website.`,
    };
  }

  // Configured + direct booking supported -> merchant collect allowed only when Razorpay is also ready (checked in paymentService)
  return {
    category,
    providerCode: chosen.code,
    providerName: chosen.name,
    configured: true,
    supportsDirectBooking: true,
    supportsHold: category === 'Flight' || category === 'Hotel',
    supportsCancellation,
    paymentFlow: 'merchant_collect',
    requiresPartnerApproval: chosen.requiresApproval,
    reason: `${chosen.name} supports server-verified agency booking orchestration.`,
  };
}

export function getAllCategoryCapabilities(): ProviderCapabilityEvaluation[] {
  const categories: BookingCategory[] = [
    'Flight',
    'Train',
    'Bus',
    'Hotel',
    'Ferry',
    'Car Rental',
    'Taxi',
    'Activity',
  ];
  return categories.map((cat) => evaluateProviderPaymentFlow(cat));
}

export async function recordBookingTransition(params: {
  bookingId: string;
  fromStatus: string;
  toStatus: string;
  actorUserId?: string | null;
  source: 'user' | 'provider' | 'webhook' | 'admin' | 'system';
  reason: string;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  await db.insert(bookingStatusHistory).values({
    bookingId: params.bookingId,
    fromStatus: params.fromStatus,
    toStatus: params.toStatus,
    actorUserId: params.actorUserId ?? null,
    source: params.source,
    reason: params.reason,
    metadata: params.metadata ?? {},
  });
}

export async function enqueueRecoveryJob(params: {
  bookingId: string;
  jobType: 'PROVIDER_STATUS_CHECK' | 'TICKET_GENERATION' | 'PAYMENT_RECONCILE' | 'AUTO_REFUND_REVIEW';
  idempotencyKey: string;
  payload?: Record<string, unknown>;
  delayMs?: number;
}): Promise<void> {
  await db
    .insert(bookingRecoveryJobs)
    .values({
      bookingId: params.bookingId,
      jobType: params.jobType,
      idempotencyKey: params.idempotencyKey,
      status: 'PENDING',
      nextRunAt: new Date(Date.now() + (params.delayMs ?? 15_000)),
      payload: params.payload ?? {},
    })
    .onConflictDoNothing({ target: bookingRecoveryJobs.idempotencyKey });
}

/**
 * Provider-independent booking orchestration sequence executed STRICTLY after
 * verified Razorpay payment capture:
 * 1. Check existing provider_bookings record first (NEVER blindly retry booking).
 * 2. If provider API is not live/configured, move to BOOKING_FAILED & enqueue AUTO_REFUND_REVIEW.
 * 3. Otherwise mark BOOKING_IN_PROGRESS and persist idempotent provider submission state.
 * 4. Trigger ticket generation strictly when verified provider confirmation is stored.
 */
export async function orchestrateBookingAfterPayment(params: {
  bookingId: string;
  actorUserId?: string | null;
  source: 'webhook' | 'user' | 'admin' | 'system';
}): Promise<{
  status: string;
  providerStatus: string;
  ticketIssued: boolean;
  message: string;
}> {
  const [booking] = await db.select().from(bookings).where(eq(bookings.id, params.bookingId)).limit(1);
  if (!booking) {
    return { status: 'NOT_FOUND', providerStatus: 'UNAVAILABLE', ticketIssued: false, message: 'Booking not found.' };
  }

  // Already ticketed or confirmed -> idempotent return
  if (booking.status === 'TICKET_ISSUED') {
    return { status: booking.status, providerStatus: 'CONFIRMED', ticketIssued: true, message: 'Booking already confirmed and ticket issued.' };
  }

  const category = normalizeBookingCategory(booking.type);
  const capability = evaluateProviderPaymentFlow(category, booking.details?.['providerCode']);

  // Check for existing upstream booking record BEFORE creating a new submission
  const [existingPb] = await db
    .select()
    .from(providerBookings)
    .where(eq(providerBookings.bookingId, booking.id))
    .orderBy(desc(providerBookings.updatedAt))
    .limit(1);

  if (existingPb?.providerStatus === 'CONFIRMED') {
    const tkt = await issueTicketForConfirmedBooking(booking.id);
    return {
      status: tkt.ok ? 'TICKET_ISSUED' : 'TICKET_PENDING',
      providerStatus: 'CONFIRMED',
      ticketIssued: tkt.ok,
      message: tkt.ok ? 'Verified provider booking found and ticket issued.' : tkt.error,
    };
  }

  const prevStatus = booking.status;

  // Guard: If provider cannot complete live direct booking, NEVER fabricate a PNR or ticket!
  if (!capability.configured || !capability.supportsDirectBooking) {
    const targetStatus = canTransitionBooking(prevStatus, 'BOOKING_FAILED') ? 'BOOKING_FAILED' : prevStatus;
    await db
      .update(bookings)
      .set({
        status: targetStatus,
        ticketStatus: 'NOT_ISSUED',
        providerPaymentFlow: capability.paymentFlow,
        updatedAt: new Date(),
      })
      .where(eq(bookings.id, booking.id));

    if (existingPb) {
      await db
        .update(providerBookings)
        .set({
          providerStatus: 'UNAVAILABLE',
          errorCode: 'PROVIDER_NOT_CONFIGURED',
          errorMessage: capability.reason,
          lastCheckedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(providerBookings.id, existingPb.id));
    } else {
      await db.insert(providerBookings).values({
        bookingId: booking.id,
        providerCode: capability.providerCode,
        category,
        idempotencyKey: `pb-${booking.id}-${capability.providerCode}`,
        providerOfferId: booking.details?.['offerId'] ?? '',
        providerStatus: 'UNAVAILABLE',
        supportsHold: capability.supportsHold,
        supportsDirectBooking: capability.supportsDirectBooking,
        isOfficialConfirmation: false,
        paymentFlow: capability.paymentFlow,
        errorCode: 'PROVIDER_NOT_CONFIGURED',
        errorMessage: capability.reason,
        lastCheckedAt: new Date(),
      });
    }

    await recordBookingTransition({
      bookingId: booking.id,
      fromStatus: prevStatus,
      toStatus: targetStatus,
      actorUserId: params.actorUserId,
      source: params.source,
      reason: `Payment captured but ${capability.providerName} cannot fulfill live direct booking. Flagged for automatic refund review.`,
    });

    await enqueueRecoveryJob({
      bookingId: booking.id,
      jobType: 'AUTO_REFUND_REVIEW',
      idempotencyKey: `refund-review-${booking.id}`,
      payload: { reason: capability.reason, providerCode: capability.providerCode },
    });

    await db.insert(notifications).values({
      userId: booking.userId,
      title: 'Booking Confirmation Pending Review',
      message: `Your payment for ${booking.reference} was received, but ${capability.providerName} could not confirm live inventory automatically. Our team has flagged this order for priority refund review.`,
      type: 'booking',
    });

    return {
      status: targetStatus,
      providerStatus: 'UNAVAILABLE',
      ticketIssued: false,
      message: capability.reason,
    };
  }

  // Provider IS configured and supports direct booking -> move to BOOKING_IN_PROGRESS
  // and record submitted state awaiting real provider order/PNR callback or admin verification.
  // We never invent synthetic PNRs or fake confirmations.
  const nextStatus = canTransitionBooking(prevStatus, 'BOOKING_IN_PROGRESS') ? 'BOOKING_IN_PROGRESS' : 'BOOKING_PENDING';
  await db
    .update(bookings)
    .set({
      status: nextStatus,
      ticketStatus: 'NOT_ISSUED',
      providerPaymentFlow: capability.paymentFlow,
      updatedAt: new Date(),
    })
    .where(eq(bookings.id, booking.id));

  if (!existingPb) {
    await db.insert(providerBookings).values({
      bookingId: booking.id,
      providerCode: capability.providerCode,
      category,
      idempotencyKey: `pb-${booking.id}-${crypto.createHash('sha256').update(booking.reference).digest('hex').slice(0, 12)}`,
      providerOfferId: booking.details?.['offerId'] ?? '',
      providerStatus: 'SUBMITTED',
      supportsHold: capability.supportsHold,
      supportsDirectBooking: true,
      isOfficialConfirmation: false,
      paymentFlow: capability.paymentFlow,
      lastCheckedAt: new Date(),
      sanitizedResponse: { note: 'Awaiting live upstream provider order confirmation before issuing ticket.' },
    });
  } else {
    await db
      .update(providerBookings)
      .set({ providerStatus: 'SUBMITTED', lastCheckedAt: new Date(), updatedAt: new Date() })
      .where(eq(providerBookings.id, existingPb.id));
  }

  await recordBookingTransition({
    bookingId: booking.id,
    fromStatus: prevStatus,
    toStatus: nextStatus,
    actorUserId: params.actorUserId,
    source: params.source,
    reason: `Submitted to ${capability.providerName} for confirmation. Status check queued prior to any retry.`,
  });

  await enqueueRecoveryJob({
    bookingId: booking.id,
    jobType: 'PROVIDER_STATUS_CHECK',
    idempotencyKey: `pb-check-${booking.id}-1`,
    payload: { providerCode: capability.providerCode },
    delayMs: 30_000,
  });

  return {
    status: nextStatus,
    providerStatus: 'SUBMITTED',
    ticketIssued: false,
    message: `Booking submitted to ${capability.providerName}. Ticket will issue automatically upon verified provider confirmation.`,
  };
}

/**
 * Initiates a cancellation workflow. Refund is NEVER issued blindly before
 * provider cancellation confirmation is recorded (or booking had already failed).
 */
export async function createCancellationRequest(params: {
  bookingId: string;
  userId: string;
  reason: string;
  estimatedFeeInr?: number;
}): Promise<{ ok: true; requestId: string; stage: string; refundableAmountInr: number } | { ok: false; error: string }> {
  const [booking] = await db.select().from(bookings).where(eq(bookings.id, params.bookingId)).limit(1);
  if (!booking) return { ok: false, error: 'Booking not found.' };
  if (booking.userId !== params.userId) return { ok: false, error: 'Unauthorized booking access.' };

  if (booking.status === 'CANCELLED' || booking.status === 'REFUNDED') {
    return { ok: false, error: `Booking is already ${booking.status}.` };
  }

  const totalInr = Number(booking.totalAmountInr || 0);
  const feeInr = Math.min(Math.max(0, Number(params.estimatedFeeInr ?? 0)), totalInr);
  const refundableInr = Math.max(0, Math.round((totalInr - feeInr) * 100) / 100);

  const [pb] = await db
    .select()
    .from(providerBookings)
    .where(eq(providerBookings.bookingId, booking.id))
    .orderBy(desc(providerBookings.updatedAt))
    .limit(1);

  const hasConfirmedUpstream = pb?.providerStatus === 'CONFIRMED';
  const initialStage = hasConfirmedUpstream ? 'REQUESTED' : 'PROVIDER_CONFIRMED';

  const [reqRow] = await db
    .insert(cancellationRequests)
    .values({
      bookingId: booking.id,
      userId: params.userId,
      providerCode: pb?.providerCode ?? booking.details?.['providerCode'] ?? '',
      stage: initialStage,
      reason: params.reason.trim().slice(0, 600),
      cancellationFeeInr: feeInr.toFixed(2),
      refundableAmountInr: refundableInr.toFixed(2),
      providerConfirmedAt: hasConfirmedUpstream ? null : new Date(),
      notes: hasConfirmedUpstream
        ? 'Awaiting provider cancellation confirmation before refund initiation.'
        : 'No active upstream provider PNR confirmed; eligible for direct cancellation/refund review.',
    })
    .returning();

  const prevStatus = booking.status;
  const nextStatus = canTransitionBooking(prevStatus, 'CANCELLATION_PENDING')
    ? 'CANCELLATION_PENDING'
    : 'CANCEL_REQUESTED';

  await db
    .update(bookings)
    .set({ status: nextStatus, updatedAt: new Date() })
    .where(eq(bookings.id, booking.id));

  await recordBookingTransition({
    bookingId: booking.id,
    fromStatus: prevStatus,
    toStatus: nextStatus,
    actorUserId: params.userId,
    source: 'user',
    reason: `Cancellation requested: ${params.reason.trim().slice(0, 140) || 'Customer request'}`,
    metadata: { cancellationRequestId: reqRow.id, stage: initialStage },
  });

  await db.insert(paymentAuditLogs).values({
    bookingId: booking.id,
    actorUserId: params.userId,
    actorRole: 'user',
    eventType: 'CANCELLATION_REQUESTED',
    severity: 'INFO',
    message: `Cancellation requested for ${booking.reference} (stage: ${initialStage}).`,
    metadata: { feeInr, refundableInr },
  });

  return { ok: true, requestId: reqRow.id, stage: initialStage, refundableAmountInr: refundableInr };
}

/**
 * Processes due recovery jobs safely without duplicating upstream bookings.
 */
export async function runPendingRecoveryJobs(limit = 10): Promise<{ processed: number; succeeded: number; failed: number }> {
  const now = new Date();
  const due = await db
    .select()
    .from(bookingRecoveryJobs)
    .where(and(eq(bookingRecoveryJobs.status, 'PENDING'), lte(bookingRecoveryJobs.nextRunAt, now)))
    .limit(limit);

  let succeeded = 0;
  let failed = 0;

  for (const job of due) {
    try {
      await db
        .update(bookingRecoveryJobs)
        .set({ status: 'RUNNING', attempts: job.attempts + 1, updatedAt: new Date() })
        .where(eq(bookingRecoveryJobs.id, job.id));

      if (job.jobType === 'TICKET_GENERATION') {
        const res = await issueTicketForConfirmedBooking(job.bookingId);
        await db
          .update(bookingRecoveryJobs)
          .set({
            status: res.ok ? 'SUCCEEDED' : job.attempts + 1 >= job.maxAttempts ? 'NEEDS_MANUAL_REVIEW' : 'PENDING',
            lastError: res.ok ? null : res.error,
            nextRunAt: new Date(Date.now() + 60_000 * Math.pow(2, job.attempts)),
            updatedAt: new Date(),
          })
          .where(eq(bookingRecoveryJobs.id, job.id));
        if (res.ok) succeeded += 1;
        else failed += 1;
      } else {
        // PROVIDER_STATUS_CHECK / AUTO_REFUND_REVIEW / PAYMENT_RECONCILE wait for live adapter/admin confirmation
        await db
          .update(bookingRecoveryJobs)
          .set({
            status: 'NEEDS_MANUAL_REVIEW',
            lastError: 'Awaiting live provider confirmation or admin reconciliation action.',
            updatedAt: new Date(),
          })
          .where(eq(bookingRecoveryJobs.id, job.id));
        succeeded += 1;
      }
    } catch (err) {
      failed += 1;
      await db
        .update(bookingRecoveryJobs)
        .set({
          status: job.attempts + 1 >= job.maxAttempts ? 'FAILED' : 'PENDING',
          lastError: err instanceof Error ? err.message : 'Unknown recovery error',
          nextRunAt: new Date(Date.now() + 60_000 * Math.pow(2, job.attempts)),
          updatedAt: new Date(),
        })
        .where(eq(bookingRecoveryJobs.id, job.id));
    }
  }

  return { processed: due.length, succeeded, failed };
}
