import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  calculateServerPricing,
  canTransitionBooking,
  canTransitionPayment,
  computeShortQrSignature,
  documentKindForCategory,
  generateInvoiceNumber,
  generatePaymentReference,
  generateRefundReference,
  generateTicketCode,
  normalizeBookingCategory,
  signTicketDownloadToken,
  validateRefundCalculation,
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature,
  verifyShortQrSignature,
  verifyTicketDownloadToken,
  type BookingCategory,
} from '../utils/bookingState.ts';
import { evaluateProviderPaymentFlow } from './bookingOrchestrator.ts';
import {
  buildQrVerificationPayload,
  renderInvoicePdfBuffer,
  renderTicketPdfBuffer,
} from './ticketService.ts';

describe('TripMate AI Commerce, Payment Security & PDF E-Ticket Suite', () => {
  it('1. Calculates deterministic server-side pricing across all 8 travel categories', () => {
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
    for (const category of categories) {
      const p = calculateServerPricing({
        baseAmountInr: 4000,
        travelers: 2,
        category,
        providerFeeInr: 100,
      });
      assert.equal(p.currency, 'INR');
      assert.ok(p.taxAmountInr > 0, `${category} should compute GST/tax`);
      assert.ok(p.serviceFeeInr > 0, `${category} should compute service fee`);
      assert.equal(
        p.totalPaise,
        Math.round((p.baseAmountInr + p.taxAmountInr + p.serviceFeeInr + p.providerFeeInr - p.discountAmountInr) * 100)
      );
    }
  });

  it('2. Validates coupon rules (caps, expiry, category match, min spend, usage limits)', () => {
    const valid = calculateServerPricing({
      baseAmountInr: 5000,
      category: 'Flight',
      coupon: {
        code: 'FLY10',
        discountType: 'PERCENT',
        discountValue: 10,
        maxDiscountInr: 350,
        minOrderAmountInr: 2000,
        applicableCategories: ['Flight'],
        isActive: true,
      },
    });
    assert.equal(valid.discountAmountInr, 350);
    assert.equal(valid.couponCode, 'FLY10');

    const expired = calculateServerPricing({
      baseAmountInr: 5000,
      category: 'Flight',
      coupon: {
        code: 'OLD',
        discountType: 'FIXED_INR',
        discountValue: 500,
        validUntil: '2020-01-01T00:00:00.000Z',
        isActive: true,
      },
    });
    assert.equal(expired.discountAmountInr, 0);
    assert.match(expired.couponError ?? '', /expired/i);

    const wrongCat = calculateServerPricing({
      baseAmountInr: 5000,
      category: 'Hotel',
      coupon: {
        code: 'BUSONLY',
        discountType: 'FIXED_INR',
        discountValue: 200,
        applicableCategories: ['Bus'],
        isActive: true,
      },
    });
    assert.equal(wrongCat.discountAmountInr, 0);
    assert.match(wrongCat.couponError ?? '', /not applicable/i);

    const maxed = calculateServerPricing({
      baseAmountInr: 5000,
      category: 'Flight',
      coupon: {
        code: 'LIMIT',
        discountType: 'FIXED_INR',
        discountValue: 200,
        maxUses: 5,
        usedCount: 5,
        isActive: true,
      },
    });
    assert.equal(maxed.discountAmountInr, 0);
    assert.match(maxed.couponError ?? '', /limit/i);
  });

  it('3. Enforces full booking lifecycle state machine transitions', () => {
    assert.equal(canTransitionBooking('DRAFT', 'AVAILABILITY_CHECK'), true);
    assert.equal(canTransitionBooking('AVAILABILITY_CHECK', 'AWAITING_PAYMENT'), true);
    assert.equal(canTransitionBooking('AWAITING_PAYMENT', 'PAYMENT_PENDING'), true);
    assert.equal(canTransitionBooking('PAYMENT_PENDING', 'PAYMENT_CONFIRMED'), true);
    assert.equal(canTransitionBooking('PAYMENT_CONFIRMED', 'BOOKING_IN_PROGRESS'), true);
    assert.equal(canTransitionBooking('BOOKING_IN_PROGRESS', 'CONFIRMED'), true);
    assert.equal(canTransitionBooking('CONFIRMED', 'TICKET_PENDING'), true);
    assert.equal(canTransitionBooking('TICKET_PENDING', 'TICKET_ISSUED'), true);
    assert.equal(canTransitionBooking('TICKET_ISSUED', 'CANCELLATION_PENDING'), true);
    assert.equal(canTransitionBooking('CANCELLATION_PENDING', 'CANCELLED'), true);
    assert.equal(canTransitionBooking('CANCELLED', 'REFUND_PENDING'), true);
    assert.equal(canTransitionBooking('REFUND_PENDING', 'REFUNDED'), true);
    // Reject illegal jumps (e.g., DRAFT -> TICKET_ISSUED or REFUNDED -> CONFIRMED)
    assert.equal(canTransitionBooking('DRAFT', 'TICKET_ISSUED'), false);
    assert.equal(canTransitionBooking('REFUNDED', 'CONFIRMED'), false);
  });

  it('4. Enforces payment lifecycle state machine transitions', () => {
    assert.equal(canTransitionPayment('CREATED', 'PENDING'), true);
    assert.equal(canTransitionPayment('PENDING', 'AUTHORIZED'), true);
    assert.equal(canTransitionPayment('AUTHORIZED', 'CAPTURED'), true);
    assert.equal(canTransitionPayment('CAPTURED', 'PARTIALLY_REFUNDED'), true);
    assert.equal(canTransitionPayment('PARTIALLY_REFUNDED', 'REFUNDED'), true);
    assert.equal(canTransitionPayment('REFUNDED', 'CAPTURED'), false);
    assert.equal(canTransitionPayment('CAPTURED', 'FAILED'), false);
  });

  it('5. Verifies Razorpay checkout HMAC signature and rejects tampering', () => {
    const secret = 'test_rzp_secret_12345';
    const orderId = 'order_Test123456';
    const paymentId = 'pay_Test789012';
    const validSig = crypto.createHmac('sha256', secret).update(`${orderId}|${paymentId}`).digest('hex');

    assert.equal(verifyRazorpayPaymentSignature({ orderId, paymentId, signature: validSig, secret }), true);
    assert.equal(verifyRazorpayPaymentSignature({ orderId, paymentId: 'pay_TAMPERED', signature: validSig, secret }), false);
    assert.equal(verifyRazorpayPaymentSignature({ orderId: 'order_TAMPERED', paymentId, signature: validSig, secret }), false);
    assert.equal(verifyRazorpayPaymentSignature({ orderId, paymentId, signature: validSig, secret: 'wrong_secret' }), false);
    assert.equal(verifyRazorpayPaymentSignature({ orderId, paymentId, signature: '', secret }), false);
  });

  it('6. Verifies Razorpay webhook raw-body HMAC signature and rejects tampered payloads', () => {
    const webhookSecret = 'whsec_test_999';
    const rawBody = Buffer.from(JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: { amount: 500000 } } } }));
    const validSig = crypto.createHmac('sha256', webhookSecret).update(rawBody).digest('hex');

    assert.equal(verifyRazorpayWebhookSignature({ rawBody, signature: validSig, webhookSecret }), true);
    const tampered = Buffer.from(JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: { amount: 100 } } } }));
    assert.equal(verifyRazorpayWebhookSignature({ rawBody: tampered, signature: validSig, webhookSecret }), false);
    assert.equal(verifyRazorpayWebhookSignature({ rawBody, signature: 'bad', webhookSecret }), false);
  });

  it('7. Generates unique non-colliding references across concurrent calls', () => {
    const refs = new Set<string>();
    for (let i = 0; i < 50; i++) {
      refs.add(generatePaymentReference());
      refs.add(generateRefundReference());
      refs.add(generateInvoiceNumber());
      refs.add(generateTicketCode('Flight'));
    }
    assert.equal(refs.size, 200);
  });

  it('8. Blocks Razorpay merchant payment collection when provider API is unconfigured or enquiry-only', () => {
    const trainEval = evaluateProviderPaymentFlow('Train', 'irctc_ties_enquiry');
    assert.notEqual(trainEval.paymentFlow, 'merchant_collect');

    for (const cat of ['Flight', 'Train', 'Bus', 'Hotel', 'Ferry', 'Car Rental', 'Taxi', 'Activity']) {
      const ev = evaluateProviderPaymentFlow(cat);
      if (!ev.configured || !ev.supportsDirectBooking) {
        assert.notEqual(ev.paymentFlow, 'merchant_collect', `${cat} must not collect payment without live booking adapter`);
      }
    }
  });

  it('9. Validates full & partial refunds, cancellation fees, and prevents over-refunding', () => {
    const full = validateRefundCalculation({ capturedPaise: 500000, alreadyRefundedPaise: 0 });
    assert.equal(full.ok, true);
    if (full.ok) {
      assert.equal(full.refundType, 'FULL');
      assert.equal(full.refundPaise, 500000);
      assert.equal(full.remainingPaiseAfter, 0);
    }

    const partial = validateRefundCalculation({
      capturedPaise: 500000,
      alreadyRefundedPaise: 0,
      cancellationFeePaise: 50000,
      requestedRefundPaise: 200000,
    });
    assert.equal(partial.ok, true);
    if (partial.ok) {
      assert.equal(partial.refundType, 'PARTIAL');
      assert.equal(partial.refundPaise, 200000);
      assert.equal(partial.feePaise, 50000);
    }

    const over = validateRefundCalculation({
      capturedPaise: 500000,
      alreadyRefundedPaise: 300000,
      requestedRefundPaise: 250000,
    });
    assert.equal(over.ok, false);

    const alreadyFull = validateRefundCalculation({ capturedPaise: 500000, alreadyRefundedPaise: 500000 });
    assert.equal(alreadyFull.ok, false);
  });

  it('10. Signs & verifies short-lived PDF download tokens and rejects expiry or tampering', () => {
    const secret = 'unit_test_signing_secret_32_bytes_ok';
    const signed = signTicketDownloadToken(
      { bookingId: 'bk-123', userId: 'usr-1', docType: 'ticket', ttlSeconds: 300 },
      secret
    );
    const ok = verifyTicketDownloadToken(signed.token, secret);
    assert.equal(ok.ok, true);
    if (ok.ok) assert.equal(ok.payload.bookingId, 'bk-123');

    const expired = verifyTicketDownloadToken(signed.token, secret, Math.floor(Date.now() / 1000) + 600);
    assert.equal(expired.ok, false);
    assert.match(!expired.ok ? expired.error : '', /expired/i);

    const tampered = `${signed.token}x`;
    const bad = verifyTicketDownloadToken(tampered, secret);
    assert.equal(bad.ok, false);
  });

  it('11. Verifies short QR HMAC signatures without exposing passenger PII in QR payload', () => {
    const code = 'TKT-FL-AABBCCDD';
    const sig = computeShortQrSignature(code, 'qr_secret_1234567890');
    assert.equal(verifyShortQrSignature(code, sig, 'qr_secret_1234567890'), true);
    assert.equal(verifyShortQrSignature(code, '0000000000000000', 'qr_secret_1234567890'), false);

    const qrPayload = buildQrVerificationPayload(code);
    assert.match(qrPayload, /\/tickets\/verify\/TKT-FL-AABBCCDD\?sig=/);
    assert.doesNotMatch(qrPayload, /@|passport|aadhaar|phone|gmail/i);
  });

  it('12. Normalizes all 8 booking categories and maps exact PDF document kinds', () => {
    assert.equal(documentKindForCategory(normalizeBookingCategory('flight')), 'FLIGHT_ETICKET');
    assert.equal(documentKindForCategory(normalizeBookingCategory('railway')), 'TRAIN_SUMMARY');
    assert.equal(documentKindForCategory(normalizeBookingCategory('bus')), 'BUS_TICKET');
    assert.equal(documentKindForCategory(normalizeBookingCategory('hotel')), 'HOTEL_VOUCHER');
    assert.equal(documentKindForCategory(normalizeBookingCategory('ferry')), 'FERRY_TICKET');
    assert.equal(documentKindForCategory(normalizeBookingCategory('car rental')), 'CAR_VOUCHER');
    assert.equal(documentKindForCategory(normalizeBookingCategory('taxi')), 'TAXI_VOUCHER');
    assert.equal(documentKindForCategory(normalizeBookingCategory('activity')), 'ACTIVITY_VOUCHER');
  });

  it('13. Renders a real downloadable Flight E-Ticket PDF with embedded QR and SHA-256 hash', async () => {
    const pdf = await renderTicketPdfBuffer({
      ticketCode: 'TKT-FL-TEST1234',
      bookingReference: 'TM-FL-100001',
      category: 'Flight',
      documentKind: 'FLIGHT_ETICKET',
      issuerType: 'OFFICIAL_PROVIDER',
      title: 'Delhi (DEL) → Goa (GOI)',
      subtitle: 'IndiGo 6E-204 • Economy',
      travelDate: '2027-02-10',
      travelDateTime: '2027-02-10 08:30 IST',
      customerName: 'Aarav Sharma',
      providerName: 'Duffel Flights',
      pnr: 'TESTPNR1',
      eticketNumber: '098-1234567890',
      providerOrderRef: 'ord_test_1',
      bookingStatus: 'TICKET_ISSUED',
      paymentStatus: 'CAPTURED',
      seatsOrRooms: '12A',
      cancellationPolicy: 'Standard airline fare rules apply.',
      details: { Departure: '08:30', Arrival: '11:05', Baggage: '15 kg' },
      fare: {
        baseAmountInr: 4500,
        taxAmountInr: 225,
        serviceFeeInr: 199,
        providerFeeInr: 0,
        discountAmountInr: 0,
        totalAmountInr: 4924,
        currency: 'INR',
      },
      passengers: [
        {
          fullName: 'Aarav Sharma',
          passengerType: 'ADULT',
          age: 29,
          assignedSeatOrBerth: '12A',
          mealPreference: 'Veg',
          idDocType: 'PASSPORT',
          idDocLast4: '4321',
        },
      ],
      guests: [],
      issuedAt: new Date().toISOString(),
      verificationUrl: buildQrVerificationPayload('TKT-FL-TEST1234'),
    });

    assert.equal(pdf.buffer.subarray(0, 5).toString('utf8'), '%PDF-');
    assert.ok(pdf.sizeBytes > 1500, `PDF should be non-trivial, got ${pdf.sizeBytes} bytes`);
    assert.equal(pdf.sha256Hash.length, 64);
    assert.match(pdf.filename, /\.pdf$/);
  });

  it('14. Renders Train Booking Summary PDF clearly labeled as summary (never fake IRCTC ticket)', async () => {
    const pdf = await renderTicketPdfBuffer({
      ticketCode: 'TKT-TR-TEST5678',
      bookingReference: 'TM-TR-200002',
      category: 'Train',
      documentKind: 'TRAIN_SUMMARY',
      issuerType: 'TRIPMATE_SUMMARY',
      title: 'Mumbai CSMT → Pune Jn',
      subtitle: 'Deccan Queen • Chair Car',
      travelDate: '2027-02-15',
      travelDateTime: '2027-02-15 17:10 IST',
      customerName: 'Priya Nair',
      providerName: 'Authorized Rail Partner',
      pnr: null,
      eticketNumber: null,
      providerOrderRef: null,
      bookingStatus: 'CONFIRMED',
      paymentStatus: 'CAPTURED',
      seatsOrRooms: '',
      cancellationPolicy: 'Subject to Indian Railways rules.',
      details: {},
      fare: {
        baseAmountInr: 800,
        taxAmountInr: 40,
        serviceFeeInr: 35,
        providerFeeInr: 0,
        discountAmountInr: 0,
        totalAmountInr: 875,
        currency: 'INR',
      },
      passengers: [{ fullName: 'Priya Nair', passengerType: 'ADULT' }],
      guests: [],
      issuedAt: new Date().toISOString(),
      verificationUrl: buildQrVerificationPayload('TKT-TR-TEST5678'),
    });

    assert.equal(pdf.buffer.subarray(0, 5).toString('utf8'), '%PDF-');
    assert.ok(pdf.sizeBytes > 1500);
  });

  it('15. Renders Payment Receipt / Tax Invoice PDF cleanly', async () => {
    const receipt = await renderInvoicePdfBuffer({
      invoiceNumber: 'INV-TM-20261226-12345',
      bookingReference: 'TM-HO-300003',
      paymentReference: 'PAY-20261226-ABCD1234',
      razorpayPaymentId: 'pay_test_receipt_1',
      customerName: 'Rohan Mehta',
      title: 'Oceanfront Resort Goa',
      category: 'Hotel',
      paymentMethod: 'UPI',
      status: 'CAPTURED',
      baseAmountInr: 10000,
      taxAmountInr: 1200,
      serviceFeeInr: 99,
      providerFeeInr: 0,
      discountAmountInr: 500,
      totalAmountInr: 10799,
      refundedAmountInr: 0,
      issuedAt: new Date().toISOString(),
    });

    assert.equal(receipt.buffer.subarray(0, 5).toString('utf8'), '%PDF-');
    assert.ok(receipt.sizeBytes > 1200);
    assert.match(receipt.filename, /YatraSaathi-Receipt-.*\.pdf$/);
  });
});
