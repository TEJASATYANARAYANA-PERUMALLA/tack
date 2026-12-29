import crypto from 'node:crypto';
import { eq, desc, and, inArray } from 'drizzle-orm';
import { db } from '../../../src/db/index.ts';
import {
  bookings,
  payments,
  paymentEvents,
  refunds,
  invoices,
  cancellationRequests,
  paymentAuditLogs,
  notifications,
  coupons,
  providerBookings,
} from '../../../src/db/schema.ts';
import { env, hasRazorpayCredentials } from '../config/env.ts';
import { razorpayAdapter } from '../providers/razorpayAdapter.ts';
import { sanitizeSecurityMetadata } from '../security/rbac.ts';
import {
  calculateServerPricing,
  canTransitionBooking,
  fromPaise,
  generateInvoiceNumber,
  generatePaymentReference,
  generateRefundReference,
  normalizeBookingCategory,
  toPaise,
  validateRefundCalculation,
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature,
} from '../utils/bookingState.ts';
import {
  enqueueRecoveryJob,
  evaluateProviderPaymentFlow,
  orchestrateBookingAfterPayment,
  recordBookingTransition,
} from './bookingOrchestrator.ts';

export async function writePaymentAuditLog(entry: {
  bookingId?: string | null;
  paymentId?: string | null;
  actorUserId?: string | null;
  actorRole?: string;
  eventType: string;
  severity?: 'INFO' | 'WARN' | 'CRITICAL';
  message: string;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  try {
    await db.insert(paymentAuditLogs).values({
      bookingId: entry.bookingId ?? null,
      paymentId: entry.paymentId ?? null,
      actorUserId: entry.actorUserId ?? null,
      actorRole: entry.actorRole ?? 'system',
      eventType: entry.eventType,
      severity: entry.severity ?? 'INFO',
      message: entry.message.slice(0, 500),
      metadata: sanitizeSecurityMetadata(entry.metadata ?? {}),
    });
  } catch {
    // Non-blocking audit log guard
  }
}

export function getCheckoutRuntimeConfig() {
  const razorpayConfigured = hasRazorpayCredentials();
  const webhookConfigured = Boolean(env.providers.razorpayWebhookSecret);
  return {
    razorpayConfigured,
    webhookConfigured,
    mode: env.providers.razorpayKeyId.startsWith('rzp_live_') ? 'live' : razorpayConfigured ? 'test' : 'not_configured',
    keyId: razorpayConfigured ? razorpayAdapter.getCheckoutPublicKeyId() : null,
    currency: 'INR' as const,
    supportedMethods: ['upi', 'card', 'netbanking', 'wallet'],
  };
}

/**
 * Creates a backend-verified Razorpay order for a booking, OR reuses an active
 * pending order (preventing duplicate orders from double-clicks / retries).
 */
export async function createOrReuseRazorpayOrder(params: {
  bookingId: string;
  userId: string;
  userRole?: string;
  idempotencyKey?: string;
  termsAccepted?: boolean;
}): Promise<
  | {
      ok: true;
      reused: boolean;
      keyId: string;
      mode: 'live' | 'sandbox';
      orderId: string;
      paymentReference: string;
      amountPaise: number;
      amountInr: number;
      currency: 'INR';
      bookingReference: string;
      customerName: string;
    }
  | {
      ok: false;
      httpStatus: number;
      code: string;
      error: string;
    }
> {
  const [booking] = await db.select().from(bookings).where(eq(bookings.id, params.bookingId)).limit(1);
  if (!booking) return { ok: false, httpStatus: 404, code: 'BOOKING_NOT_FOUND', error: 'Booking not found.' };
  if (booking.userId !== params.userId && params.userRole !== 'ADMIN' && params.userRole !== 'SUPER_ADMIN') {
    return { ok: false, httpStatus: 403, code: 'FORBIDDEN', error: 'You do not have access to this booking.' };
  }

  // Never allow duplicate payment for already paid/confirmed bookings
  if (
    booking.paymentStatus === 'CAPTURED' ||
    ['PAYMENT_CONFIRMED', 'BOOKING_IN_PROGRESS', 'BOOKING_PENDING', 'CONFIRMED', 'TICKET_PENDING', 'TICKET_ISSUED'].includes(
      booking.status
    )
  ) {
    return { ok: false, httpStatus: 409, code: 'ALREADY_PAID', error: 'Payment has already been captured for this booking.' };
  }

  if (['CANCELLED', 'REFUNDED'].includes(booking.status)) {
    return { ok: false, httpStatus: 409, code: 'BOOKING_CLOSED', error: `Cannot pay for a ${booking.status} booking.` };
  }

  // Terms check
  if (params.termsAccepted && !booking.termsAcceptedAt) {
    await db.update(bookings).set({ termsAcceptedAt: new Date(), updatedAt: new Date() }).where(eq(bookings.id, booking.id));
  }

  // Quote expiration check
  if (booking.quoteExpiresAt && booking.quoteExpiresAt.getTime() < Date.now()) {
    return {
      ok: false,
      httpStatus: 409,
      code: 'QUOTE_EXPIRED',
      error: 'The fare quote has expired. Please revalidate the price before proceeding to payment.',
    };
  }

  // Price-change approval check
  if (
    booking.revalidatedAmountInr &&
    Number(booking.revalidatedAmountInr) !== Number(booking.totalAmountInr) &&
    !booking.priceChangeApprovedAt
  ) {
    return {
      ok: false,
      httpStatus: 409,
      code: 'PRICE_CHANGE_APPROVAL_REQUIRED',
      error: 'The fare has changed during revalidation. Please review and approve the updated price before paying.',
    };
  }

  // CRITICAL: Do not collect Razorpay payment if provider does not support direct booking
  const capability = evaluateProviderPaymentFlow(booking.type, booking.details?.['providerCode']);
  if (capability.paymentFlow !== 'merchant_collect') {
    return {
      ok: false,
      httpStatus: 422,
      code: capability.paymentFlow === 'provider_redirect' ? 'PROVIDER_REDIRECT_ONLY' : 'PROVIDER_UNAVAILABLE',
      error: capability.reason,
    };
  }

  if (!hasRazorpayCredentials()) {
    return {
      ok: false,
      httpStatus: 503,
      code: 'PAYMENT_NOT_CONFIGURED',
      error: 'Razorpay payment gateway is not configured on the server (RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET missing).',
    };
  }

  // Recompute authoritative total on the server (never trust client amount)
  const category = normalizeBookingCategory(booking.type);
  let activeCoupon = null;
  if (booking.couponCode) {
    const [cp] = await db.select().from(coupons).where(eq(coupons.code, booking.couponCode)).limit(1);
    activeCoupon = cp ?? null;
  }
  const baseAmt = Number(booking.baseAmountInr || 0) > 0 ? Number(booking.baseAmountInr) : Number(booking.totalAmountInr);
  const pricing =
    Number(booking.baseAmountInr || 0) > 0
      ? calculateServerPricing({
          baseAmountInr: baseAmt,
          travelers: booking.travelers,
          category,
          providerFeeInr: Number(booking.providerFeeInr || 0),
          coupon: activeCoupon,
        })
      : {
          totalPaise: toPaise(Number(booking.totalAmountInr)),
          totalAmountInr: Number(booking.totalAmountInr),
          currency: 'INR' as const,
        };

  if (pricing.totalPaise <= 0) {
    return { ok: false, httpStatus: 400, code: 'INVALID_AMOUNT', error: 'Calculated payable amount must be positive.' };
  }

  // Idempotency / active pending order reuse
  const existingPending = await db
    .select()
    .from(payments)
    .where(and(eq(payments.bookingId, booking.id), inArray(payments.status, ['CREATED', 'PENDING'])))
    .orderBy(desc(payments.createdAt))
    .limit(1);

  const reusable = existingPending[0];
  if (
    reusable?.providerOrderId &&
    (reusable.amountPaise ?? toPaise(Number(reusable.amountInr))) === pricing.totalPaise
  ) {
    const keyId = razorpayAdapter.getCheckoutPublicKeyId()!;
    return {
      ok: true,
      reused: true,
      keyId,
      mode: env.providers.razorpayKeyId.startsWith('rzp_live_') ? 'live' : 'sandbox',
      orderId: reusable.providerOrderId,
      paymentReference: reusable.paymentReference ?? generatePaymentReference(),
      amountPaise: pricing.totalPaise,
      amountInr: pricing.totalAmountInr,
      currency: 'INR',
      bookingReference: booking.reference,
      customerName: booking.customerName,
    };
  }

  const idemKey = params.idempotencyKey?.trim().slice(0, 120) || `rzp-ord-${booking.id}-${pricing.totalPaise}`;
  const [byIdem] = await db.select().from(payments).where(eq(payments.idempotencyKey, idemKey)).limit(1);
  if (byIdem?.providerOrderId && byIdem.status !== 'FAILED') {
    const keyId = razorpayAdapter.getCheckoutPublicKeyId()!;
    return {
      ok: true,
      reused: true,
      keyId,
      mode: env.providers.razorpayKeyId.startsWith('rzp_live_') ? 'live' : 'sandbox',
      orderId: byIdem.providerOrderId,
      paymentReference: byIdem.paymentReference ?? generatePaymentReference(),
      amountPaise: byIdem.amountPaise ?? toPaise(Number(byIdem.amountInr)),
      amountInr: Number(byIdem.amountInr),
      currency: 'INR',
      bookingReference: booking.reference,
      customerName: booking.customerName,
    };
  }

  const paymentReference = generatePaymentReference();
  const orderResult = await razorpayAdapter.createOrder({
    amountPaise: pricing.totalPaise,
    currency: 'INR',
    receipt: booking.reference,
    notes: {
      bookingId: booking.id,
      bookingRef: booking.reference,
      paymentRef: paymentReference,
      category,
    },
  });

  if (!('orderId' in orderResult)) {
    return { ok: false, httpStatus: 503, code: 'PAYMENT_NOT_CONFIGURED', error: orderResult.message };
  }

  const [createdPayment] = await db
    .insert(payments)
    .values({
      bookingId: booking.id,
      userId: booking.userId,
      bookingRef: booking.reference,
      customerName: booking.customerName,
      provider: 'razorpay',
      providerOrderId: orderResult.orderId,
      method: 'Razorpay Checkout',
      amountInr: pricing.totalAmountInr.toFixed(2),
      amountPaise: pricing.totalPaise,
      currency: 'INR',
      status: 'PENDING',
      paymentReference,
      idempotencyKey: idemKey,
      signatureVerified: false,
    })
    .returning();

  const prevStatus = booking.status;
  const nextStatus = canTransitionBooking(prevStatus, 'PAYMENT_PENDING') ? 'PAYMENT_PENDING' : prevStatus;
  await db
    .update(bookings)
    .set({
      status: nextStatus,
      paymentStatus: 'PENDING',
      totalAmountInr: pricing.totalAmountInr.toFixed(2),
      updatedAt: new Date(),
    })
    .where(eq(bookings.id, booking.id));

  await recordBookingTransition({
    bookingId: booking.id,
    fromStatus: prevStatus,
    toStatus: nextStatus,
    actorUserId: params.userId,
    source: 'user',
    reason: `Razorpay order created (${orderResult.orderId}).`,
    metadata: { paymentId: createdPayment.id, paymentReference },
  });

  await writePaymentAuditLog({
    bookingId: booking.id,
    paymentId: createdPayment.id,
    actorUserId: params.userId,
    actorRole: 'user',
    eventType: 'ORDER_CREATED',
    message: `Created Razorpay order ${orderResult.orderId} for ₹${pricing.totalAmountInr.toFixed(2)}.`,
    metadata: { orderId: orderResult.orderId, amountPaise: pricing.totalPaise },
  });

  return {
    ok: true,
    reused: false,
    keyId: razorpayAdapter.getCheckoutPublicKeyId()!,
    mode: orderResult.mode,
    orderId: orderResult.orderId,
    paymentReference,
    amountPaise: pricing.totalPaise,
    amountInr: pricing.totalAmountInr,
    currency: 'INR',
    bookingReference: booking.reference,
    customerName: booking.customerName,
  };
}

/**
 * Ensures a paid invoice row exists exactly once per captured payment.
 */
async function ensurePaidInvoice(params: {
  bookingId: string;
  userId: string;
  paymentId: string;
  baseAmountInr: number;
  taxAmountInr: number;
  totalAmountInr: number;
}): Promise<string> {
  const [existing] = await db
    .select()
    .from(invoices)
    .where(eq(invoices.paymentId, params.paymentId))
    .limit(1);
  if (existing) return existing.invoiceNumber;

  const invoiceNumber = generateInvoiceNumber();
  await db.insert(invoices).values({
    invoiceNumber,
    userId: params.userId,
    bookingId: params.bookingId,
    paymentId: params.paymentId,
    currency: 'INR',
    subtotalAmount: params.baseAmountInr.toFixed(2),
    taxAmount: params.taxAmountInr.toFixed(2),
    totalAmount: params.totalAmountInr.toFixed(2),
    status: 'PAID',
  });
  return invoiceNumber;
}

/**
 * Verifies Razorpay Checkout signature AND cross-checks amount/currency/status
 * against Razorpay's API before marking payment captured and triggering orchestration.
 */
export async function verifyAndCaptureRazorpayPayment(params: {
  orderId: string;
  paymentId: string;
  signature: string;
  userId: string;
  userRole?: string;
}): Promise<
  | {
      ok: true;
      idempotent: boolean;
      paymentStatus: string;
      bookingStatus: string;
      bookingId: string;
      orchestrationMessage: string;
      invoiceNumber: string | null;
    }
  | { ok: false; httpStatus: number; code: string; error: string }
> {
  if (!hasRazorpayCredentials()) {
    return { ok: false, httpStatus: 503, code: 'PAYMENT_NOT_CONFIGURED', error: 'Razorpay is not configured on the server.' };
  }

  const [payment] = await db
    .select()
    .from(payments)
    .where(eq(payments.providerOrderId, params.orderId))
    .limit(1);

  if (!payment) return { ok: false, httpStatus: 404, code: 'PAYMENT_NOT_FOUND', error: 'Payment order not found.' };
  if (payment.userId !== params.userId && params.userRole !== 'ADMIN' && params.userRole !== 'SUPER_ADMIN') {
    return { ok: false, httpStatus: 403, code: 'FORBIDDEN', error: 'Unauthorized payment verification attempt.' };
  }

  // Idempotent guard: already verified & captured
  if (payment.status === 'CAPTURED' && payment.providerPaymentId === params.paymentId) {
    const [b] = await db.select().from(bookings).where(eq(bookings.id, payment.bookingId)).limit(1);
    const [inv] = await db.select().from(invoices).where(eq(invoices.paymentId, payment.id)).limit(1);
    return {
      ok: true,
      idempotent: true,
      paymentStatus: payment.status,
      bookingStatus: b?.status ?? 'PAYMENT_CONFIRMED',
      bookingId: payment.bookingId,
      orchestrationMessage: 'Payment already verified.',
      invoiceNumber: inv?.invoiceNumber ?? null,
    };
  }

  const valid = verifyRazorpayPaymentSignature({
    orderId: params.orderId,
    paymentId: params.paymentId,
    signature: params.signature,
    secret: env.providers.razorpayKeySecret,
  });

  if (!valid) {
    await writePaymentAuditLog({
      bookingId: payment.bookingId,
      paymentId: payment.id,
      actorUserId: params.userId,
      actorRole: 'user',
      eventType: 'SIGNATURE_MISMATCH',
      severity: 'CRITICAL',
      message: 'Rejected Razorpay verification due to invalid HMAC signature.',
      metadata: { orderId: params.orderId, paymentId: params.paymentId },
    });
    return { ok: false, httpStatus: 400, code: 'INVALID_SIGNATURE', error: 'Payment signature verification failed.' };
  }

  // Fetch authoritative payment status, amount, currency from Razorpay API
  const expectedPaise = payment.amountPaise ?? toPaise(Number(payment.amountInr));
  let method = payment.method;
  let capturedConfirmed = true;
  const remote = await razorpayAdapter.fetchPayment(params.paymentId);
  if (remote.ok) {
    if (remote.payment.order_id && remote.payment.order_id !== params.orderId) {
      return { ok: false, httpStatus: 400, code: 'ORDER_MISMATCH', error: 'Payment does not belong to this Razorpay order.' };
    }
    if (remote.payment.currency !== 'INR') {
      return { ok: false, httpStatus: 400, code: 'CURRENCY_MISMATCH', error: `Unexpected payment currency: ${remote.payment.currency}.` };
    }
    if (remote.payment.amount !== expectedPaise) {
      await writePaymentAuditLog({
        bookingId: payment.bookingId,
        paymentId: payment.id,
        eventType: 'AMOUNT_MISMATCH',
        severity: 'CRITICAL',
        message: `Expected ${expectedPaise} paise but Razorpay reported ${remote.payment.amount} paise.`,
      });
      return { ok: false, httpStatus: 400, code: 'AMOUNT_MISMATCH', error: 'Paid amount does not match server-calculated booking total.' };
    }
    if (remote.payment.method) method = remote.payment.method.toUpperCase();
    if (remote.payment.status === 'authorized') {
      const cap = await razorpayAdapter.capturePayment({
        paymentId: params.paymentId,
        amountPaise: expectedPaise,
        currency: 'INR',
      });
      capturedConfirmed = cap.ok;
    } else if (remote.payment.status === 'failed') {
      await db
        .update(payments)
        .set({
          status: 'FAILED',
          providerPaymentId: params.paymentId,
          failureCode: remote.payment.error_code ?? 'GATEWAY_FAILED',
          failureReason: remote.payment.error_description ?? 'Payment failed at gateway.',
          updatedAt: new Date(),
        })
        .where(eq(payments.id, payment.id));
      return { ok: false, httpStatus: 400, code: 'PAYMENT_FAILED', error: remote.payment.error_description ?? 'Payment failed.' };
    }
  }

  const sigHash = crypto.createHash('sha256').update(params.signature).digest('hex');
  const nextPayStatus = capturedConfirmed ? 'CAPTURED' : 'AUTHORIZED';

  await db
    .update(payments)
    .set({
      providerPaymentId: params.paymentId,
      method,
      status: nextPayStatus,
      signatureVerified: true,
      razorpaySignatureHash: sigHash,
      authorizedAt: payment.authorizedAt ?? new Date(),
      ...(capturedConfirmed ? { capturedAt: new Date() } : {}),
      updatedAt: new Date(),
    })
    .where(eq(payments.id, payment.id));

  const [booking] = await db.select().from(bookings).where(eq(bookings.id, payment.bookingId)).limit(1);
  if (!booking) {
    return { ok: false, httpStatus: 404, code: 'BOOKING_NOT_FOUND', error: 'Booking record missing.' };
  }

  const prevStatus = booking.status;
  await db
    .update(bookings)
    .set({
      status: capturedConfirmed ? 'PAYMENT_CONFIRMED' : 'PAYMENT_PENDING',
      paymentStatus: nextPayStatus,
      updatedAt: new Date(),
    })
    .where(eq(bookings.id, booking.id));

  await recordBookingTransition({
    bookingId: booking.id,
    fromStatus: prevStatus,
    toStatus: capturedConfirmed ? 'PAYMENT_CONFIRMED' : 'PAYMENT_PENDING',
    actorUserId: params.userId,
    source: 'user',
    reason: `Razorpay payment ${params.paymentId} verified (${nextPayStatus}).`,
  });

  await writePaymentAuditLog({
    bookingId: booking.id,
    paymentId: payment.id,
    actorUserId: params.userId,
    actorRole: 'user',
    eventType: capturedConfirmed ? 'PAYMENT_CAPTURED' : 'PAYMENT_AUTHORIZED',
    message: `Payment ${params.paymentId} verified and marked ${nextPayStatus}.`,
    metadata: { method, amountPaise: expectedPaise },
  });

  let invoiceNumber: string | null = null;
  let orchestrationMessage = 'Payment authorized and awaiting capture.';

  if (capturedConfirmed) {
    invoiceNumber = await ensurePaidInvoice({
      bookingId: booking.id,
      userId: booking.userId,
      paymentId: payment.id,
      baseAmountInr: Number(booking.baseAmountInr || booking.totalAmountInr),
      taxAmountInr: Number(booking.taxAmountInr || 0),
      totalAmountInr: Number(booking.totalAmountInr),
    });

    const orch = await orchestrateBookingAfterPayment({
      bookingId: booking.id,
      actorUserId: params.userId,
      source: 'user',
    });
    orchestrationMessage = orch.message;

    return {
      ok: true,
      idempotent: false,
      paymentStatus: nextPayStatus,
      bookingStatus: orch.status,
      bookingId: booking.id,
      orchestrationMessage,
      invoiceNumber,
    };
  }

  return {
    ok: true,
    idempotent: false,
    paymentStatus: nextPayStatus,
    bookingStatus: booking.status,
    bookingId: booking.id,
    orchestrationMessage,
    invoiceNumber,
  };
}

/**
 * Processes Razorpay webhooks securely using raw-body HMAC verification,
 * replay deduplication, amount/currency guards, and full event coverage:
 * payment.captured, payment.failed, payment.authorized, order.paid,
 * refund.processed, refund.failed.
 */
export async function processRazorpayWebhook(params: {
  rawBody: Buffer;
  signature: string;
  eventIdHeader?: string;
}): Promise<{ ok: true; status: string; duplicate?: boolean } | { ok: false; httpStatus: number; error: string }> {
  const webhookSecret = env.providers.razorpayWebhookSecret;
  if (!webhookSecret) {
    return { ok: false, httpStatus: 503, error: 'Webhook secret not configured on server.' };
  }

  const verified = verifyRazorpayWebhookSignature({
    rawBody: params.rawBody,
    signature: params.signature,
    webhookSecret,
  });
  if (!verified) {
    await writePaymentAuditLog({
      eventType: 'WEBHOOK_SIGNATURE_INVALID',
      severity: 'CRITICAL',
      message: 'Rejected Razorpay webhook due to invalid X-Razorpay-Signature.',
    });
    return { ok: false, httpStatus: 400, error: 'Invalid webhook signature.' };
  }

  let payload: {
    event?: string;
    payload?: {
      payment?: {
        entity?: {
          id?: string;
          order_id?: string;
          amount?: number;
          currency?: string;
          method?: string;
          status?: string;
          error_code?: string;
          error_description?: string;
        };
      };
      order?: { entity?: { id?: string; amount?: number; currency?: string; status?: string } };
      refund?: { entity?: { id?: string; payment_id?: string; amount?: number; status?: string } };
    };
  };
  try {
    payload = JSON.parse(params.rawBody.toString('utf8'));
  } catch {
    return { ok: false, httpStatus: 400, error: 'Invalid webhook JSON payload.' };
  }

  const payloadHash = crypto.createHash('sha256').update(params.rawBody).digest('hex');
  const eventType = payload.event ?? 'unknown';
  const eventId = params.eventIdHeader?.trim() || payloadHash.slice(0, 32);

  // Deduplication check
  const [dup] = await db
    .select()
    .from(paymentEvents)
    .where(and(eq(paymentEvents.provider, 'razorpay'), eq(paymentEvents.eventId, eventId)))
    .limit(1);
  if (dup) {
    return { ok: true, status: 'IGNORED_DUPLICATE', duplicate: true };
  }

  const payEntity = payload.payload?.payment?.entity;
  const orderEntity = payload.payload?.order?.entity;
  const refundEntity = payload.payload?.refund?.entity;
  const providerOrderId = payEntity?.order_id ?? orderEntity?.id ?? null;

  let linkedPayment = null as typeof payments.$inferSelect | null;
  if (providerOrderId) {
    const [p] = await db.select().from(payments).where(eq(payments.providerOrderId, providerOrderId)).limit(1);
    linkedPayment = p ?? null;
  } else if (refundEntity?.payment_id) {
    const [p] = await db.select().from(payments).where(eq(payments.providerPaymentId, refundEntity.payment_id)).limit(1);
    linkedPayment = p ?? null;
  }

  await db.insert(paymentEvents).values({
    provider: 'razorpay',
    eventId,
    eventType,
    paymentId: linkedPayment?.id ?? null,
    providerOrderId,
    payloadHash,
    signatureVerified: true,
    processingStatus: 'PROCESSED',
  });

  if (eventType === 'payment.authorized' && linkedPayment) {
    await db
      .update(payments)
      .set({
        status: linkedPayment.status === 'CAPTURED' ? 'CAPTURED' : 'AUTHORIZED',
        providerPaymentId: payEntity?.id ?? linkedPayment.providerPaymentId,
        method: payEntity?.method?.toUpperCase() ?? linkedPayment.method,
        authorizedAt: new Date(),
        webhookEventId: eventId,
        signatureVerified: true,
        updatedAt: new Date(),
      })
      .where(eq(payments.id, linkedPayment.id));
    await writePaymentAuditLog({
      bookingId: linkedPayment.bookingId,
      paymentId: linkedPayment.id,
      eventType: 'WEBHOOK_PAYMENT_AUTHORIZED',
      message: `Webhook authorized payment ${payEntity?.id ?? ''}.`,
    });
  } else if ((eventType === 'payment.captured' || eventType === 'order.paid') && linkedPayment) {
    const expectedPaise = linkedPayment.amountPaise ?? toPaise(Number(linkedPayment.amountInr));
    const reportedAmount = payEntity?.amount ?? orderEntity?.amount ?? expectedPaise;
    const reportedCurrency = payEntity?.currency ?? orderEntity?.currency ?? 'INR';

    if (reportedCurrency !== 'INR' || reportedAmount !== expectedPaise) {
      await writePaymentAuditLog({
        bookingId: linkedPayment.bookingId,
        paymentId: linkedPayment.id,
        eventType: 'WEBHOOK_AMOUNT_OR_CURRENCY_MISMATCH',
        severity: 'CRITICAL',
        message: `Expected ${expectedPaise} INR, webhook reported ${reportedAmount} ${reportedCurrency}.`,
      });
      await enqueueRecoveryJob({
        bookingId: linkedPayment.bookingId,
        jobType: 'PAYMENT_RECONCILE',
        idempotencyKey: `mismatch-${eventId}`,
        payload: { reportedAmount, reportedCurrency, expectedPaise },
      });
      return { ok: true, status: 'MISMATCH_FLAGGED' };
    }

    const wasAlreadyCaptured = linkedPayment.status === 'CAPTURED';
    await db
      .update(payments)
      .set({
        status: 'CAPTURED',
        providerPaymentId: payEntity?.id ?? linkedPayment.providerPaymentId,
        method: payEntity?.method?.toUpperCase() ?? linkedPayment.method,
        capturedAt: linkedPayment.capturedAt ?? new Date(),
        webhookEventId: eventId,
        signatureVerified: true,
        updatedAt: new Date(),
      })
      .where(eq(payments.id, linkedPayment.id));

    const [booking] = await db.select().from(bookings).where(eq(bookings.id, linkedPayment.bookingId)).limit(1);
    if (booking) {
      if (!wasAlreadyCaptured) {
        await db
          .update(bookings)
          .set({ paymentStatus: 'CAPTURED', status: 'PAYMENT_CONFIRMED', updatedAt: new Date() })
          .where(eq(bookings.id, booking.id));

        await ensurePaidInvoice({
          bookingId: booking.id,
          userId: booking.userId,
          paymentId: linkedPayment.id,
          baseAmountInr: Number(booking.baseAmountInr || booking.totalAmountInr),
          taxAmountInr: Number(booking.taxAmountInr || 0),
          totalAmountInr: Number(booking.totalAmountInr),
        });

        await orchestrateBookingAfterPayment({
          bookingId: booking.id,
          source: 'webhook',
        });
      }
    }
    await writePaymentAuditLog({
      bookingId: linkedPayment.bookingId,
      paymentId: linkedPayment.id,
      eventType: 'WEBHOOK_PAYMENT_CAPTURED',
      message: `Webhook ${eventType} processed for ${providerOrderId}.`,
    });
  } else if (eventType === 'payment.failed' && linkedPayment) {
    if (linkedPayment.status !== 'CAPTURED') {
      await db
        .update(payments)
        .set({
          status: 'FAILED',
          providerPaymentId: payEntity?.id ?? linkedPayment.providerPaymentId,
          failureCode: payEntity?.error_code ?? 'FAILED',
          failureReason: payEntity?.error_description ?? 'Payment failed at gateway.',
          webhookEventId: eventId,
          updatedAt: new Date(),
        })
        .where(eq(payments.id, linkedPayment.id));
      await db
        .update(bookings)
        .set({ paymentStatus: 'FAILED', updatedAt: new Date() })
        .where(eq(bookings.id, linkedPayment.bookingId));
      await writePaymentAuditLog({
        bookingId: linkedPayment.bookingId,
        paymentId: linkedPayment.id,
        eventType: 'WEBHOOK_PAYMENT_FAILED',
        severity: 'WARN',
        message: `Payment failed: ${payEntity?.error_description ?? 'Unknown error'}.`,
      });
    }
  } else if ((eventType === 'refund.processed' || eventType === 'refund.failed') && refundEntity?.id) {
    const [rfd] = await db
      .select()
      .from(refunds)
      .where(eq(refunds.providerRefundId, refundEntity.id))
      .limit(1);
    if (rfd) {
      const processed = eventType === 'refund.processed';
      await db
        .update(refunds)
        .set({
          status: processed ? 'PROCESSED' : 'FAILED',
          ...(processed ? { processedAt: new Date() } : { failureReason: 'Razorpay reported refund failure.' }),
          updatedAt: new Date(),
        })
        .where(eq(refunds.id, rfd.id));
      if (processed && linkedPayment) {
        const allRefunds = await db
          .select()
          .from(refunds)
          .where(and(eq(refunds.paymentId, linkedPayment.id), eq(refunds.status, 'PROCESSED')));
        const refundedPaise = allRefunds.reduce((sum, r) => sum + toPaise(Number(r.amountInr)), 0);
        const capturedPaise = linkedPayment.amountPaise ?? toPaise(Number(linkedPayment.amountInr));
        const fullRefund = refundedPaise >= capturedPaise;
        await db
          .update(payments)
          .set({
            refundedAmountInr: fromPaise(refundedPaise).toFixed(2),
            status: fullRefund ? 'REFUNDED' : 'PARTIALLY_REFUNDED',
            updatedAt: new Date(),
          })
          .where(eq(payments.id, linkedPayment.id));
        if (fullRefund) {
          await db
            .update(bookings)
            .set({ status: 'REFUNDED', paymentStatus: 'REFUNDED', updatedAt: new Date() })
            .where(eq(bookings.id, linkedPayment.bookingId));
        }
      }
      await writePaymentAuditLog({
        bookingId: rfd.bookingId,
        paymentId: rfd.paymentId,
        eventType: processed ? 'WEBHOOK_REFUND_PROCESSED' : 'WEBHOOK_REFUND_FAILED',
        severity: processed ? 'INFO' : 'WARN',
        message: `Webhook ${eventType} updated refund ${rfd.refundReference ?? refundEntity.id}.`,
      });
    }
  }

  return { ok: true, status: 'PROCESSED' };
}

/**
 * Reconciles a delayed/interrupted Razorpay checkout by querying Razorpay's API directly.
 */
export async function reconcileBookingPayment(bookingId: string): Promise<{
  ok: boolean;
  status: string;
  message: string;
}> {
  const [payment] = await db
    .select()
    .from(payments)
    .where(eq(payments.bookingId, bookingId))
    .orderBy(desc(payments.createdAt))
    .limit(1);

  if (!payment || !payment.providerOrderId) {
    return { ok: false, status: 'NO_ORDER', message: 'No Razorpay order found for this booking yet.' };
  }

  const res = await razorpayAdapter.fetchOrderPayments(payment.providerOrderId);
  if (!res.ok) {
    return { ok: false, status: res.status, message: res.message };
  }

  const expectedPaise = payment.amountPaise ?? toPaise(Number(payment.amountInr));
  const captured = res.items.find((i) => i.status === 'captured' && i.currency === 'INR' && i.amount === expectedPaise);

  if (captured) {
    await db
      .update(payments)
      .set({
        providerPaymentId: captured.id,
        status: 'CAPTURED',
        method: captured.method?.toUpperCase() ?? payment.method,
        capturedAt: payment.capturedAt ?? new Date(),
        signatureVerified: true,
        updatedAt: new Date(),
      })
      .where(eq(payments.id, payment.id));

    const [booking] = await db.select().from(bookings).where(eq(bookings.id, bookingId)).limit(1);
    if (booking) {
      await ensurePaidInvoice({
        bookingId: booking.id,
        userId: booking.userId,
        paymentId: payment.id,
        baseAmountInr: Number(booking.baseAmountInr || booking.totalAmountInr),
        taxAmountInr: Number(booking.taxAmountInr || 0),
        totalAmountInr: Number(booking.totalAmountInr),
      });
      const orch = await orchestrateBookingAfterPayment({ bookingId, source: 'system' });
      return { ok: true, status: orch.status, message: `Reconciled captured payment ${captured.id}. ${orch.message}` };
    }
  }

  const failed = res.items.find((i) => i.status === 'failed');
  if (failed && payment.status !== 'CAPTURED') {
    await db
      .update(payments)
      .set({
        status: 'FAILED',
        failureCode: failed.error_code ?? 'FAILED',
        failureReason: failed.error_description ?? 'Payment failed at gateway.',
        updatedAt: new Date(),
      })
      .where(eq(payments.id, payment.id));
    await db.update(bookings).set({ paymentStatus: 'FAILED', updatedAt: new Date() }).where(eq(bookings.id, bookingId));
    return { ok: true, status: 'FAILED', message: 'Reconciled payment as FAILED.' };
  }

  return { ok: true, status: payment.status, message: 'No captured payment found yet at Razorpay.' };
}

/**
 * Initiates a full or partial refund through the Razorpay Refund API.
 * Enforces:
 * - Captured balance guard (prevents double-refunds or over-refunding)
 * - Provider cancellation confirmation check BEFORE refunding confirmed bookings
 * - Audit log + customer notification
 */
export async function initiateRefund(params: {
  paymentId: string;
  actorUserId: string;
  actorRole: string;
  requestedRefundInr?: number;
  cancellationFeeInr?: number;
  reason: string;
  providerCancellationRef?: string;
  adminOverrideForFailedBooking?: boolean;
}): Promise<
  | {
      ok: true;
      refundId: string;
      refundReference: string;
      providerRefundId: string;
      amountInr: number;
      refundType: 'FULL' | 'PARTIAL';
      status: string;
    }
  | { ok: false; httpStatus: number; code: string; error: string }
> {
  const [payment] = await db.select().from(payments).where(eq(payments.id, params.paymentId)).limit(1);
  if (!payment) return { ok: false, httpStatus: 404, code: 'PAYMENT_NOT_FOUND', error: 'Payment record not found.' };

  if (!['CAPTURED', 'PARTIALLY_REFUNDED'].includes(payment.status)) {
    return {
      ok: false,
      httpStatus: 409,
      code: 'NOT_REFUNDABLE_STATUS',
      error: `Cannot refund a payment with status ${payment.status}.`,
    };
  }

  const [booking] = await db.select().from(bookings).where(eq(bookings.id, payment.bookingId)).limit(1);
  if (!booking) return { ok: false, httpStatus: 404, code: 'BOOKING_NOT_FOUND', error: 'Associated booking not found.' };

  // Enforce provider cancellation confirmation before refund for confirmed upstream bookings
  const [pb] = await db
    .select()
    .from(providerBookings)
    .where(eq(providerBookings.bookingId, booking.id))
    .orderBy(desc(providerBookings.updatedAt))
    .limit(1);

  if (pb?.providerStatus === 'CONFIRMED' && !params.providerCancellationRef && !params.adminOverrideForFailedBooking) {
    const [cancelReq] = await db
      .select()
      .from(cancellationRequests)
      .where(and(eq(cancellationRequests.bookingId, booking.id), eq(cancellationRequests.stage, 'PROVIDER_CONFIRMED')))
      .limit(1);
    if (!cancelReq) {
      return {
        ok: false,
        httpStatus: 409,
        code: 'PROVIDER_CANCELLATION_REQUIRED',
        error: 'Provider cancellation must be confirmed before initiating a refund for a confirmed booking.',
      };
    }
  }

  const calc = validateRefundCalculation({
    capturedPaise: payment.amountPaise ?? toPaise(Number(payment.amountInr)),
    alreadyRefundedPaise: toPaise(Number(payment.refundedAmountInr || 0)),
    requestedRefundPaise: params.requestedRefundInr != null ? toPaise(params.requestedRefundInr) : undefined,
    cancellationFeePaise: params.cancellationFeeInr != null ? toPaise(params.cancellationFeeInr) : 0,
  });
  if (!calc.ok) {
    return { ok: false, httpStatus: 400, code: 'INVALID_REFUND_AMOUNT', error: calc.error };
  }

  if (!payment.providerPaymentId) {
    return { ok: false, httpStatus: 409, code: 'MISSING_GATEWAY_PAYMENT_ID', error: 'No Razorpay payment ID is recorded for this transaction.' };
  }

  const refundReference = generateRefundReference();
  const rzpRefund = await razorpayAdapter.createRefund({
    paymentId: payment.providerPaymentId,
    amountPaise: calc.refundPaise,
    receipt: refundReference,
    notes: {
      bookingId: booking.id,
      bookingRef: booking.reference,
      refundRef: refundReference,
      reason: params.reason.slice(0, 120),
    },
  });

  if (!rzpRefund.ok) {
    return {
      ok: false,
      httpStatus: rzpRefund.status === 'NOT_CONFIGURED' ? 503 : 502,
      code: rzpRefund.status === 'NOT_CONFIGURED' ? 'PAYMENT_NOT_CONFIGURED' : 'GATEWAY_REFUND_ERROR',
      error: rzpRefund.message,
    };
  }

  const refundStatus = rzpRefund.status === 'processed' ? 'PROCESSED' : 'PENDING';
  const refundAmountInr = fromPaise(calc.refundPaise);
  const feeAmountInr = fromPaise(calc.feePaise);

  const [refundRow] = await db
    .insert(refunds)
    .values({
      paymentId: payment.id,
      bookingId: booking.id,
      providerRefundId: rzpRefund.refundId,
      refundReference,
      refundType: calc.refundType,
      amountInr: refundAmountInr.toFixed(2),
      cancellationFeeInr: feeAmountInr.toFixed(2),
      currency: 'INR',
      reason: params.reason.trim().slice(0, 400),
      providerCancellationRef: params.providerCancellationRef ?? null,
      initiatedByUserId: params.actorUserId,
      status: refundStatus,
      ...(refundStatus === 'PROCESSED' ? { processedAt: new Date() } : {}),
    })
    .returning();

  const newRefundedTotal = fromPaise(toPaise(Number(payment.refundedAmountInr || 0)) + calc.refundPaise);
  const isFullyRefunded = calc.remainingPaiseAfter === 0;

  await db
    .update(payments)
    .set({
      refundedAmountInr: newRefundedTotal.toFixed(2),
      status: refundStatus === 'PROCESSED' ? (isFullyRefunded ? 'REFUNDED' : 'PARTIALLY_REFUNDED') : 'REFUND_PENDING',
      updatedAt: new Date(),
    })
    .where(eq(payments.id, payment.id));

  await db
    .update(bookings)
    .set({
      status: refundStatus === 'PROCESSED' && isFullyRefunded ? 'REFUNDED' : 'REFUND_PENDING',
      paymentStatus: refundStatus === 'PROCESSED' ? (isFullyRefunded ? 'REFUNDED' : 'PARTIALLY_REFUNDED') : 'REFUND_PENDING',
      updatedAt: new Date(),
    })
    .where(eq(bookings.id, booking.id));

  await db
    .update(cancellationRequests)
    .set({
      stage: refundStatus === 'PROCESSED' ? 'REFUND_PROCESSED' : 'REFUND_INITIATED',
      cancellationFeeInr: feeAmountInr.toFixed(2),
      refundableAmountInr: refundAmountInr.toFixed(2),
      reviewedByUserId: params.actorUserId,
      updatedAt: new Date(),
    })
    .where(eq(cancellationRequests.bookingId, booking.id));

  await writePaymentAuditLog({
    bookingId: booking.id,
    paymentId: payment.id,
    actorUserId: params.actorUserId,
    actorRole: params.actorRole,
    eventType: 'REFUND_INITIATED',
    message: `${calc.refundType} refund ${refundReference} (${rzpRefund.refundId}) for ₹${refundAmountInr.toFixed(2)} initiated.`,
    metadata: { feeAmountInr, refundStatus, providerRefundId: rzpRefund.refundId },
  });

  await db.insert(notifications).values({
    userId: booking.userId,
    title: refundStatus === 'PROCESSED' ? 'Refund Processed' : 'Refund Initiated',
    message: `A ${calc.refundType.toLowerCase()} refund of ₹${refundAmountInr.toFixed(2)} for ${booking.reference} (Ref: ${refundReference}) has been ${refundStatus.toLowerCase()}.`,
    type: 'booking',
  });

  return {
    ok: true,
    refundId: refundRow.id,
    refundReference,
    providerRefundId: rzpRefund.refundId,
    amountInr: refundAmountInr,
    refundType: calc.refundType,
    status: refundStatus,
  };
}
