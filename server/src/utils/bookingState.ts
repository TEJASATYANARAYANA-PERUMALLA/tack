import crypto from 'node:crypto';
import { getDocumentSigningSecret } from '../config/env.ts';

export type BookingCategory =
  | 'Flight'
  | 'Train'
  | 'Bus'
  | 'Hotel'
  | 'Resort'
  | 'Homestay'
  | 'Ferry'
  | 'Cruise'
  | 'Car Rental'
  | 'Taxi'
  | 'Tour Package'
  | 'Activity';

export type TicketDesignTheme =
  | 'auto'
  | 'yatrasaathi'
  | 'airline'
  | 'rail'
  | 'hotel'
  | 'minimal';

export type BookingLifecycleStatus =
  | 'DRAFT'
  | 'AVAILABILITY_CHECK'
  | 'QUOTED'
  | 'PRICE_REVALIDATION'
  | 'AWAITING_USER_CONFIRMATION'
  | 'AWAITING_PAYMENT'
  | 'PAYMENT_PENDING'
  | 'PAYMENT_CONFIRMED'
  | 'BOOKING_IN_PROGRESS'
  | 'BOOKING_PENDING'
  | 'CONFIRMED'
  | 'TICKET_PENDING'
  | 'TICKET_ISSUED'
  | 'BOOKING_FAILED'
  | 'FAILED'
  | 'CANCELLATION_PENDING'
  | 'CANCEL_REQUESTED'
  | 'CANCELLED'
  | 'REFUND_PENDING'
  | 'REFUNDED';

export type PaymentLifecycleStatus =
  | 'CREATED'
  | 'PENDING'
  | 'AUTHORIZED'
  | 'CAPTURED'
  | 'FAILED'
  | 'REFUND_PENDING'
  | 'PARTIALLY_REFUNDED'
  | 'REFUNDED';

export type TicketDocumentKind =
  | 'FLIGHT_ETICKET'
  | 'TRAIN_SUMMARY'
  | 'BUS_TICKET'
  | 'HOTEL_VOUCHER'
  | 'RESORT_VOUCHER'
  | 'HOMESTAY_VOUCHER'
  | 'FERRY_TICKET'
  | 'CRUISE_TICKET'
  | 'CAR_VOUCHER'
  | 'TAXI_VOUCHER'
  | 'TOUR_VOUCHER'
  | 'ACTIVITY_VOUCHER';

const ALLOWED_TRANSITIONS: Record<BookingLifecycleStatus, ReadonlyArray<BookingLifecycleStatus>> = {
  DRAFT: ['AVAILABILITY_CHECK', 'QUOTED', 'AWAITING_USER_CONFIRMATION', 'AWAITING_PAYMENT', 'CANCELLED'],
  AVAILABILITY_CHECK: ['QUOTED', 'PRICE_REVALIDATION', 'AWAITING_USER_CONFIRMATION', 'AWAITING_PAYMENT', 'BOOKING_FAILED', 'FAILED', 'CANCELLED'],
  QUOTED: ['PRICE_REVALIDATION', 'AWAITING_USER_CONFIRMATION', 'AWAITING_PAYMENT', 'CANCELLED'],
  PRICE_REVALIDATION: ['AWAITING_USER_CONFIRMATION', 'AWAITING_PAYMENT', 'QUOTED', 'BOOKING_FAILED', 'FAILED', 'CANCELLED'],
  AWAITING_USER_CONFIRMATION: ['AWAITING_PAYMENT', 'PAYMENT_PENDING', 'CANCELLED'],
  AWAITING_PAYMENT: ['PAYMENT_PENDING', 'PAYMENT_CONFIRMED', 'BOOKING_FAILED', 'FAILED', 'CANCELLED'],
  PAYMENT_PENDING: ['PAYMENT_CONFIRMED', 'BOOKING_IN_PROGRESS', 'BOOKING_PENDING', 'BOOKING_FAILED', 'FAILED', 'CANCELLED'],
  PAYMENT_CONFIRMED: ['BOOKING_IN_PROGRESS', 'BOOKING_PENDING', 'CONFIRMED', 'BOOKING_FAILED', 'REFUND_PENDING'],
  BOOKING_IN_PROGRESS: ['CONFIRMED', 'TICKET_PENDING', 'BOOKING_FAILED', 'FAILED', 'REFUND_PENDING'],
  BOOKING_PENDING: ['CONFIRMED', 'TICKET_PENDING', 'BOOKING_FAILED', 'FAILED', 'REFUND_PENDING'],
  CONFIRMED: ['TICKET_PENDING', 'TICKET_ISSUED', 'CANCELLATION_PENDING', 'CANCEL_REQUESTED', 'CANCELLED'],
  TICKET_PENDING: ['TICKET_ISSUED', 'CANCELLATION_PENDING', 'CANCEL_REQUESTED', 'CANCELLED'],
  TICKET_ISSUED: ['CANCELLATION_PENDING', 'CANCEL_REQUESTED', 'CANCELLED'],
  BOOKING_FAILED: ['DRAFT', 'AVAILABILITY_CHECK', 'REFUND_PENDING', 'REFUNDED'],
  FAILED: ['DRAFT', 'AVAILABILITY_CHECK', 'REFUND_PENDING', 'REFUNDED'],
  CANCELLATION_PENDING: ['CANCELLED', 'REFUND_PENDING', 'CONFIRMED', 'TICKET_ISSUED'],
  CANCEL_REQUESTED: ['CANCELLATION_PENDING', 'CANCELLED', 'REFUND_PENDING', 'CONFIRMED', 'TICKET_ISSUED'],
  CANCELLED: ['REFUND_PENDING', 'REFUNDED'],
  REFUND_PENDING: ['REFUNDED', 'PARTIALLY_REFUNDED' as BookingLifecycleStatus, 'BOOKING_FAILED', 'FAILED'],
  REFUNDED: [],
};

const ALLOWED_PAYMENT_TRANSITIONS: Record<PaymentLifecycleStatus, ReadonlyArray<PaymentLifecycleStatus>> = {
  CREATED: ['PENDING', 'AUTHORIZED', 'CAPTURED', 'FAILED'],
  PENDING: ['AUTHORIZED', 'CAPTURED', 'FAILED'],
  AUTHORIZED: ['CAPTURED', 'FAILED', 'REFUND_PENDING'],
  CAPTURED: ['REFUND_PENDING', 'PARTIALLY_REFUNDED', 'REFUNDED'],
  FAILED: ['PENDING'],
  REFUND_PENDING: ['PARTIALLY_REFUNDED', 'REFUNDED', 'CAPTURED'],
  PARTIALLY_REFUNDED: ['REFUND_PENDING', 'PARTIALLY_REFUNDED', 'REFUNDED'],
  REFUNDED: [],
};

export function canTransitionBooking(from: string, to: string): boolean {
  if (from === to) return true;
  const allowed = ALLOWED_TRANSITIONS[from as BookingLifecycleStatus];
  if (!allowed) return false;
  return allowed.includes(to as BookingLifecycleStatus);
}

export function canTransitionPayment(from: string, to: string): boolean {
  if (from === to) return true;
  const allowed = ALLOWED_PAYMENT_TRANSITIONS[from as PaymentLifecycleStatus];
  if (!allowed) return false;
  return allowed.includes(to as PaymentLifecycleStatus);
}

export function mapBookingStatusForUI(
  status: string
): 'Confirmed' | 'Pending' | 'Cancelled' | 'Refunded' {
  switch (status) {
    case 'CONFIRMED':
    case 'TICKET_PENDING':
    case 'TICKET_ISSUED':
      return 'Confirmed';
    case 'CANCELLED':
    case 'BOOKING_FAILED':
    case 'FAILED':
      return 'Cancelled';
    case 'REFUNDED':
      return 'Refunded';
    default:
      return 'Pending';
  }
}

export function mapPaymentStatusForUI(
  status: string
): 'Captured' | 'Pending' | 'Refunded' | 'Failed' {
  switch (status) {
    case 'CAPTURED':
    case 'PARTIALLY_REFUNDED':
      return 'Captured';
    case 'REFUNDED':
      return 'Refunded';
    case 'FAILED':
      return 'Failed';
    default:
      return 'Pending';
  }
}

export function normalizeBookingCategory(raw?: string | null): BookingCategory {
  const s = (raw ?? '').trim().toLowerCase();
  if (s.includes('taxi') || s.includes('cab') || s.includes('transfer')) return 'Taxi';
  if (s.includes('car') || s.includes('rental') || s.includes('self-drive') || s.includes('self drive')) return 'Car Rental';
  if (s.includes('bus') || s.includes('coach')) return 'Bus';
  if (s.includes('train') || s.includes('rail') || s.includes('irctc')) return 'Train';
  if (s.includes('homestay') || s.includes('bnb') || s.includes('villa')) return 'Homestay';
  if (s.includes('resort')) return 'Resort';
  if (s.includes('hotel') || s.includes('stay') || s.includes('room')) return 'Hotel';
  if (s.includes('cruise')) return 'Cruise';
  if (s.includes('ferry') || s.includes('boat')) return 'Ferry';
  if (s.includes('tour') || s.includes('package')) return 'Tour Package';
  if (s.includes('flight') || /\bair(line|fare|ways?)?\b/.test(s)) return 'Flight';
  return 'Activity';
}

export function documentKindForCategory(category: BookingCategory): TicketDocumentKind {
  switch (category) {
    case 'Flight':
      return 'FLIGHT_ETICKET';
    case 'Train':
      return 'TRAIN_SUMMARY';
    case 'Bus':
      return 'BUS_TICKET';
    case 'Hotel':
      return 'HOTEL_VOUCHER';
    case 'Resort':
      return 'RESORT_VOUCHER';
    case 'Homestay':
      return 'HOMESTAY_VOUCHER';
    case 'Ferry':
      return 'FERRY_TICKET';
    case 'Cruise':
      return 'CRUISE_TICKET';
    case 'Car Rental':
      return 'CAR_VOUCHER';
    case 'Taxi':
      return 'TAXI_VOUCHER';
    case 'Tour Package':
      return 'TOUR_VOUCHER';
    case 'Activity':
      return 'ACTIVITY_VOUCHER';
  }
}

export function generateBookingReference(type: string): string {
  const prefix = type.replace(/[^A-Za-z]/g, '').slice(0, 2).toUpperCase() || 'TM';
  const rand = crypto.randomInt(100000, 999999);
  return `TM-${prefix}-${rand}`;
}

export function generatePaymentReference(): string {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const rand = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `PAY-${datePart}-${rand}`;
}

export function generateRefundReference(): string {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const rand = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `RFD-${datePart}-${rand}`;
}

export function generateInvoiceNumber(): string {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const rand = crypto.randomInt(10000, 99999);
  return `INV-TM-${datePart}-${rand}`;
}

export function generateTicketCode(category: BookingCategory): string {
  const prefix = category.replace(/[^A-Za-z]/g, '').slice(0, 2).toUpperCase() || 'TM';
  const rand = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `TKT-${prefix}-${rand}`;
}

export function verifyRazorpayPaymentSignature(params: {
  orderId: string;
  paymentId: string;
  signature: string;
  secret: string;
}): boolean {
  if (!params.secret || !params.orderId || !params.paymentId || !params.signature) {
    return false;
  }
  const payload = `${params.orderId}|${params.paymentId}`;
  const expected = crypto.createHmac('sha256', params.secret).update(payload).digest('hex');
  const expectedBuf = Buffer.from(expected, 'utf8');
  const receivedBuf = Buffer.from(params.signature, 'utf8');
  if (expectedBuf.length !== receivedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, receivedBuf);
}

export function verifyRazorpayWebhookSignature(params: {
  rawBody: string | Buffer;
  signature: string;
  webhookSecret: string;
}): boolean {
  if (!params.webhookSecret || !params.signature) {
    return false;
  }
  const expected = crypto
    .createHmac('sha256', params.webhookSecret)
    .update(params.rawBody)
    .digest('hex');
  const expectedBuf = Buffer.from(expected, 'utf8');
  const receivedBuf = Buffer.from(params.signature, 'utf8');
  if (expectedBuf.length !== receivedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, receivedBuf);
}

export function computeEqualSplitsInr(totalAmountInr: number, memberCount: number): number[] {
  if (memberCount <= 0) return [];
  const totalPaise = Math.round(totalAmountInr * 100);
  const basePaise = Math.floor(totalPaise / memberCount);
  const remainder = totalPaise - basePaise * memberCount;
  return Array.from({ length: memberCount }, (_, idx) => (basePaise + (idx < remainder ? 1 : 0)) / 100);
}

export interface CouponRule {
  code: string;
  discountType: 'PERCENT' | 'FIXED_INR' | string;
  discountValue: number | string;
  maxDiscountInr?: number | string | null;
  minOrderAmountInr?: number | string | null;
  applicableCategories?: string[] | null;
  maxUses?: number | null;
  usedCount?: number | null;
  isActive?: boolean;
  validFrom?: Date | string | null;
  validUntil?: Date | string | null;
}

export interface ServerPricingBreakdown {
  baseAmountInr: number;
  taxRatePercent: number;
  taxAmountInr: number;
  serviceFeeInr: number;
  providerFeeInr: number;
  discountAmountInr: number;
  couponCode: string | null;
  couponError?: string;
  totalAmountInr: number;
  totalPaise: number;
  currency: 'INR';
}

const CATEGORY_GST_PERCENT: Record<BookingCategory, number> = {
  Flight: 5,
  Train: 5,
  Bus: 5,
  Hotel: 12,
  Resort: 12,
  Homestay: 12,
  Ferry: 5,
  Cruise: 5,
  'Car Rental': 5,
  Taxi: 5,
  'Tour Package': 5,
  Activity: 18,
};

const CATEGORY_SERVICE_FEE_PAISE: Record<BookingCategory, number> = {
  Flight: 19900,
  Train: 3500,
  Bus: 2500,
  Hotel: 9900,
  Resort: 12900,
  Homestay: 7900,
  Ferry: 4900,
  Cruise: 19900,
  'Car Rental': 7900,
  Taxi: 2900,
  'Tour Package': 14900,
  Activity: 4900,
};

export function toPaise(amountInr: number): number {
  if (!Number.isFinite(amountInr) || amountInr <= 0) return 0;
  return Math.round(amountInr * 100);
}

export function fromPaise(paise: number): number {
  return Math.round(paise) / 100;
}

export function evaluateCouponDiscountPaise(params: {
  subtotalPaise: number;
  category: BookingCategory;
  coupon?: CouponRule | null;
  now?: Date;
}): { discountPaise: number; couponCode: string | null; couponError?: string } {
  const { subtotalPaise, category, coupon } = params;
  if (!coupon) return { discountPaise: 0, couponCode: null };
  const now = params.now ?? new Date();

  if (coupon.isActive === false) {
    return { discountPaise: 0, couponCode: null, couponError: 'Coupon is inactive.' };
  }
  if (coupon.validFrom && new Date(coupon.validFrom).getTime() > now.getTime()) {
    return { discountPaise: 0, couponCode: null, couponError: 'Coupon is not active yet.' };
  }
  if (coupon.validUntil && new Date(coupon.validUntil).getTime() < now.getTime()) {
    return { discountPaise: 0, couponCode: null, couponError: 'Coupon has expired.' };
  }
  if (typeof coupon.maxUses === 'number' && coupon.maxUses > 0 && (coupon.usedCount ?? 0) >= coupon.maxUses) {
    return { discountPaise: 0, couponCode: null, couponError: 'Coupon usage limit reached.' };
  }
  const cats = (coupon.applicableCategories ?? []).map((c) => c.trim().toLowerCase()).filter(Boolean);
  if (cats.length > 0 && !cats.includes(category.toLowerCase()) && !cats.includes('all')) {
    return { discountPaise: 0, couponCode: null, couponError: `Coupon is not applicable to ${category} bookings.` };
  }
  const minOrderPaise = toPaise(Number(coupon.minOrderAmountInr ?? 0));
  if (subtotalPaise < minOrderPaise) {
    return {
      discountPaise: 0,
      couponCode: null,
      couponError: `Minimum booking amount of ₹${fromPaise(minOrderPaise).toFixed(2)} required.`,
    };
  }

  const rawValue = Number(coupon.discountValue ?? 0);
  if (!Number.isFinite(rawValue) || rawValue <= 0) {
    return { discountPaise: 0, couponCode: null, couponError: 'Coupon discount is invalid.' };
  }

  let discountPaise =
    coupon.discountType === 'PERCENT'
      ? Math.round((subtotalPaise * Math.min(rawValue, 100)) / 100)
      : toPaise(rawValue);

  const maxDiscountPaise =
    coupon.maxDiscountInr != null ? toPaise(Number(coupon.maxDiscountInr)) : null;
  if (maxDiscountPaise && maxDiscountPaise > 0) {
    discountPaise = Math.min(discountPaise, maxDiscountPaise);
  }
  // Never discount below ₹1.00 minimum payable amount for Razorpay
  discountPaise = Math.min(discountPaise, Math.max(0, subtotalPaise - 100));

  return { discountPaise, couponCode: coupon.code.trim().toUpperCase() };
}

export function calculateServerPricing(params: {
  baseAmountInr: number;
  travelers?: number;
  category: BookingCategory;
  providerFeeInr?: number;
  coupon?: CouponRule | null;
  now?: Date;
}): ServerPricingBreakdown {
  const basePaise = toPaise(params.baseAmountInr);
  const taxRatePercent = CATEGORY_GST_PERCENT[params.category] ?? 5;
  const taxPaise = Math.round((basePaise * taxRatePercent) / 100);
  const serviceFeePaise = basePaise > 0 ? (CATEGORY_SERVICE_FEE_PAISE[params.category] ?? 4900) : 0;
  const providerFeePaise = toPaise(params.providerFeeInr ?? 0);
  const preDiscountPaise = basePaise + taxPaise + serviceFeePaise + providerFeePaise;

  const { discountPaise, couponCode, couponError } = evaluateCouponDiscountPaise({
    subtotalPaise: basePaise,
    category: params.category,
    coupon: params.coupon,
    now: params.now,
  });

  const totalPaise = Math.max(0, preDiscountPaise - discountPaise);

  return {
    baseAmountInr: fromPaise(basePaise),
    taxRatePercent,
    taxAmountInr: fromPaise(taxPaise),
    serviceFeeInr: fromPaise(serviceFeePaise),
    providerFeeInr: fromPaise(providerFeePaise),
    discountAmountInr: fromPaise(discountPaise),
    couponCode,
    ...(couponError ? { couponError } : {}),
    totalAmountInr: fromPaise(totalPaise),
    totalPaise,
    currency: 'INR',
  };
}

export function validateRefundCalculation(params: {
  capturedPaise: number;
  alreadyRefundedPaise: number;
  requestedRefundPaise?: number;
  cancellationFeePaise?: number;
}):
  | { ok: true; refundPaise: number; feePaise: number; refundType: 'FULL' | 'PARTIAL'; remainingPaiseAfter: number }
  | { ok: false; error: string } {
  const captured = Math.max(0, Math.round(params.capturedPaise));
  const already = Math.max(0, Math.round(params.alreadyRefundedPaise));
  const fee = Math.max(0, Math.round(params.cancellationFeePaise ?? 0));
  const available = Math.max(0, captured - already);

  if (captured <= 0) return { ok: false, error: 'Payment has no captured amount to refund.' };
  if (available <= 0) return { ok: false, error: 'This payment has already been fully refunded.' };
  if (fee > available) return { ok: false, error: 'Cancellation fee cannot exceed the refundable balance.' };

  const maxRefundAfterFee = available - fee;
  const target = params.requestedRefundPaise != null ? Math.round(params.requestedRefundPaise) : maxRefundAfterFee;

  if (target <= 0) return { ok: false, error: 'Refund amount must be greater than zero.' };
  if (target > maxRefundAfterFee) {
    return {
      ok: false,
      error: `Requested refund (₹${fromPaise(target).toFixed(2)}) exceeds available balance after cancellation fee (₹${fromPaise(maxRefundAfterFee).toFixed(2)}).`,
    };
  }

  const remainingAfter = Math.max(0, available - target);
  const refundType: 'FULL' | 'PARTIAL' = already === 0 && target + fee >= captured && fee === 0 ? 'FULL' : 'PARTIAL';
  return { ok: true, refundPaise: target, feePaise: fee, refundType, remainingPaiseAfter: remainingAfter };
}

function getTicketSigningSecret(): string {
  return getDocumentSigningSecret();
}

export function hashVerificationToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function computeShortQrSignature(ticketCode: string, secret = getTicketSigningSecret()): string {
  return crypto.createHmac('sha256', secret).update(`qr:${ticketCode}`).digest('hex').slice(0, 16);
}

export function verifyShortQrSignature(ticketCode: string, sig: string, secret = getTicketSigningSecret()): boolean {
  if (!ticketCode || !sig) return false;
  const expected = computeShortQrSignature(ticketCode, secret);
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(sig.trim(), 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export interface TicketDownloadTokenPayload {
  bookingId: string;
  userId: string;
  docType: 'ticket' | 'receipt';
  exp: number;
  nonce: string;
}

export function signTicketDownloadToken(
  params: { bookingId: string; userId: string; docType: 'ticket' | 'receipt'; ttlSeconds?: number },
  secret = getTicketSigningSecret()
): { token: string; expiresAt: string } {
  const ttl = Math.min(Math.max(params.ttlSeconds ?? 300, 30), 900);
  const exp = Math.floor(Date.now() / 1000) + ttl;
  const payload: TicketDownloadTokenPayload = {
    bookingId: params.bookingId,
    userId: params.userId,
    docType: params.docType,
    exp,
    nonce: crypto.randomBytes(6).toString('hex'),
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  return { token: `${encoded}.${sig}`, expiresAt: new Date(exp * 1000).toISOString() };
}

export function verifyTicketDownloadToken(
  token: string,
  secret = getTicketSigningSecret(),
  nowEpochSeconds = Math.floor(Date.now() / 1000)
): { ok: true; payload: TicketDownloadTokenPayload } | { ok: false; error: string } {
  if (!token || !token.includes('.')) return { ok: false, error: 'Invalid download token format.' };
  const [encoded, sig] = token.split('.');
  if (!encoded || !sig) return { ok: false, error: 'Malformed download token.' };
  const expected = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(sig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { ok: false, error: 'Download token signature verification failed.' };
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as TicketDownloadTokenPayload;
    if (!parsed.bookingId || !parsed.userId || !parsed.exp || !parsed.docType) {
      return { ok: false, error: 'Incomplete token payload.' };
    }
    if (parsed.exp < nowEpochSeconds) {
      return { ok: false, error: 'Download link has expired. Please request a new download link.' };
    }
    return { ok: true, payload: parsed };
  } catch {
    return { ok: false, error: 'Unable to parse download token payload.' };
  }
}
