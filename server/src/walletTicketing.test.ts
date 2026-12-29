import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { describe, it } from 'node:test';
import { eq, and } from 'drizzle-orm';
import { db } from '../../src/db/index.ts';
import { auditLogs, users } from '../../src/db/schema.ts';
import {
  documentKindForCategory,
  normalizeBookingCategory,
  type BookingCategory,
  type TicketDesignTheme,
} from './utils/bookingState.ts';
import {
  buildQrVerificationPayload,
  renderInvoicePdfBuffer,
  renderTicketPdfBuffer,
  resolveTicketTheme,
  type TicketRenderData,
} from './services/ticketService.ts';
import {
  buildCalendarEventsForBooking,
  buildGoogleCalendarUrl,
  serializeIcsCalendar,
} from './services/calendarService.ts';
import {
  createDocumentShareToken,
  isShareRevoked,
  listUserDocumentShares,
  recordShareCreated,
  resolveSharedPayload,
  revokeShareByJti,
  verifyDocumentShareTokenSignature,
} from './services/shareService.ts';

function makeSampleTicket(overrides: Partial<TicketRenderData> = {}): TicketRenderData {
  const category = overrides.category ?? 'Flight';
  return {
    ticketCode: 'TKT-YS-TEST1234',
    bookingReference: 'YS-FL-900101',
    category,
    documentKind: documentKindForCategory(category),
    issuerType: 'TRIPMATE_SUMMARY',
    isDemo: true,
    title: 'Delhi (DEL) to Goa (GOI)',
    subtitle: 'Non-stop Economy • Morning departure',
    travelDate: '2027-03-10',
    travelDateTime: '2027-03-10T08:15:00+05:30',
    customerName: 'Aarav Sharma',
    providerName: 'Demo Sandbox Airline',
    pnr: null,
    eticketNumber: null,
    providerOrderRef: 'DEMO-ORD-01',
    bookingStatus: 'CONFIRMED',
    paymentStatus: 'CAPTURED',
    seatsOrRooms: '12A (Window)',
    cancellationPolicy: 'Free cancellation up to 24 hours before departure.',
    details: {
      terminal: 'T3',
      baggage: '15 kg check-in + 7 kg cabin',
      api_secret: 'MUST_NEVER_APPEAR_IN_PDF',
    },
    fare: {
      baseAmountInr: 4500,
      taxAmountInr: 225,
      serviceFeeInr: 199,
      providerFeeInr: 0,
      discountAmountInr: 200,
      totalAmountInr: 4724,
      currency: 'INR',
    },
    passengers: [
      {
        fullName: 'Aarav Sharma',
        passengerType: 'ADULT',
        age: 30,
        assignedSeatOrBerth: '12A',
        mealPreference: 'Veg',
        baggageSelection: '15kg',
        idDocType: 'Passport',
        idDocLast4: '4821',
      },
    ],
    guests: [],
    issuedAt: new Date().toISOString(),
    verificationUrl: buildQrVerificationPayload('TKT-YS-TEST1234'),
    ...overrides,
  };
}

describe('Phase 2: Travel Wallet, Multi-Theme Tickets, Vouchers, Calendar & Sharing', () => {
  it('1. Normalizes all 12 booking categories and maps document kinds accurately', () => {
    const cases: Array<[string, BookingCategory, string]> = [
      ['Flight', 'Flight', 'FLIGHT_ETICKET'],
      ['Rail / IRCTC', 'Train', 'TRAIN_SUMMARY'],
      ['Luxury Coach Bus', 'Bus', 'BUS_TICKET'],
      ['Boutique Hotel', 'Hotel', 'HOTEL_VOUCHER'],
      ['Beach Resort', 'Resort', 'RESORT_VOUCHER'],
      ['Hilltop Homestay', 'Homestay', 'HOMESTAY_VOUCHER'],
      ['Island Ferry', 'Ferry', 'FERRY_TICKET'],
      ['Ocean Cruise', 'Cruise', 'CRUISE_TICKET'],
      ['Self-drive Car Rental', 'Car Rental', 'CAR_VOUCHER'],
      ['Airport Taxi Transfer', 'Taxi', 'TAXI_VOUCHER'],
      ['Heritage Tour Package', 'Tour Package', 'TOUR_VOUCHER'],
      ['Scuba Diving Activity', 'Activity', 'ACTIVITY_VOUCHER'],
    ];

    for (const [raw, expectedCat, expectedKind] of cases) {
      const cat = normalizeBookingCategory(raw);
      assert.equal(cat, expectedCat, `Expected category ${expectedCat} for "${raw}"`);
      assert.equal(documentKindForCategory(cat), expectedKind, `Expected docKind ${expectedKind} for ${cat}`);
    }
  });

  it('2. Resolves automatic and explicit ticket design themes', () => {
    assert.equal(resolveTicketTheme('auto', 'Flight').name, 'airline');
    assert.equal(resolveTicketTheme('auto', 'Train').name, 'rail');
    assert.equal(resolveTicketTheme('auto', 'Hotel').name, 'hotel');
    assert.equal(resolveTicketTheme('auto', 'Resort').name, 'hotel');
    assert.equal(resolveTicketTheme('auto', 'Homestay').name, 'hotel');
    assert.equal(resolveTicketTheme('auto', 'Activity').name, 'yatrasaathi');

    const explicit: TicketDesignTheme[] = ['yatrasaathi', 'airline', 'rail', 'hotel', 'minimal'];
    for (const t of explicit) {
      assert.equal(resolveTicketTheme(t, 'Flight').name, t);
    }
  });

  it('3. Renders valid PDF buffers for all 5 ticket themes with YatraSaathi filenames and SHA-256 hashes', async () => {
    const themes: TicketDesignTheme[] = ['yatrasaathi', 'airline', 'rail', 'hotel', 'minimal'];
    for (const theme of themes) {
      const rendered = await renderTicketPdfBuffer(makeSampleTicket({ theme }));
      assert.equal(rendered.buffer.subarray(0, 5).toString('utf8'), '%PDF-');
      assert.ok(rendered.sizeBytes > 1800, `PDF too small for theme ${theme}`);
      assert.equal(rendered.themeUsed, theme);
      assert.match(rendered.filename, /^YatraSaathi-FLIGHT_ETICKET-YS-FL-900101\.pdf$/);
      assert.equal(
        rendered.sha256Hash,
        crypto.createHash('sha256').update(rendered.buffer).digest('hex')
      );
    }
  });

  it('4. Renders Hotel, Resort, Homestay vouchers and Train/Cruise/Tour PDFs cleanly', async () => {
    const categories: BookingCategory[] = ['Hotel', 'Resort', 'Homestay', 'Train', 'Cruise', 'Tour Package'];
    for (const category of categories) {
      const isStay = category === 'Hotel' || category === 'Resort' || category === 'Homestay';
      const pdf = await renderTicketPdfBuffer(
        makeSampleTicket({
          category,
          documentKind: documentKindForCategory(category),
          title: `${category} Sample Booking`,
          isDemo: category !== 'Train',
          details: isStay
            ? {
                check_in: '2027-04-02 14:00 IST',
                check_out: '2027-04-05 11:00 IST',
                address: 'Beach Road, Candolim, Goa',
                house_rules: 'Valid government photo ID required at check-in.',
              }
            : { class: '3AC / Standard' },
          guests: isStay
            ? [
                {
                  fullName: 'Aarav Sharma',
                  roomNumberLabel: 'Room 101',
                  roomCategory: 'Deluxe Sea View',
                  guestType: 'ADULT',
                  isPrimaryGuest: true,
                  specialRequests: 'Late arrival',
                },
              ]
            : [],
          passengers: isStay ? [] : [{ fullName: 'Aarav Sharma', passengerType: 'ADULT' }],
          fare: {
            baseAmountInr: 12000,
            taxAmountInr: 1440,
            serviceFeeInr: 99,
            providerFeeInr: 0,
            discountAmountInr: 0,
            totalAmountInr: 13539,
            currency: category === 'Cruise' ? 'USD' : 'INR',
          },
        })
      );
      assert.equal(pdf.buffer.subarray(0, 5).toString('utf8'), '%PDF-');
      assert.ok(pdf.sizeBytes > 1500);
      assert.ok(pdf.filename.startsWith(`YatraSaathi-${documentKindForCategory(category)}-`));
    }
  });

  it('5. Renders separate Receipt PDF and Tax Invoice PDF (with and without GSTIN)', async () => {
    const base = {
      invoiceNumber: 'SUMMARY-YS-HT-8001',
      bookingReference: 'YS-HT-8001',
      paymentReference: 'PAY-20270310-XYZ1',
      razorpayPaymentId: null,
      customerName: 'Aarav Sharma',
      title: 'Sea Breeze Resort Goa',
      category: 'Resort',
      paymentMethod: 'UPI',
      status: 'CAPTURED',
      baseAmountInr: 10000,
      taxAmountInr: 1200,
      serviceFeeInr: 129,
      providerFeeInr: 0,
      discountAmountInr: 500,
      totalAmountInr: 10829,
      refundedAmountInr: 0,
      currency: 'INR',
      issuedAt: new Date().toISOString(),
    };

    const receipt = await renderInvoicePdfBuffer({ ...base, docVariant: 'receipt', gstin: null });
    assert.equal(receipt.buffer.subarray(0, 5).toString('utf8'), '%PDF-');
    assert.match(receipt.filename, /^YatraSaathi-Receipt-.*\.pdf$/);

    const noGstinInvoice = await renderInvoicePdfBuffer({ ...base, docVariant: 'tax_invoice', gstin: null });
    assert.equal(noGstinInvoice.buffer.subarray(0, 5).toString('utf8'), '%PDF-');
    assert.match(noGstinInvoice.filename, /^YatraSaathi-Invoice-.*\.pdf$/);

    const gstInvoice = await renderInvoicePdfBuffer({
      ...base,
      docVariant: 'tax_invoice',
      gstin: '27AAAAA0000A1Z5',
    });
    assert.equal(gstInvoice.buffer.subarray(0, 5).toString('utf8'), '%PDF-');
    assert.ok(gstInvoice.sizeBytes > 1200);
  });

  it('6. Builds deterministic RFC 5545 .ics calendars and Google Calendar links', () => {
    const hotelEvents = buildCalendarEventsForBooking({
      reference: 'YS-HT-777',
      type: 'Resort',
      title: 'Lagoon Spa Resort',
      subtitle: 'Goa',
      provider: 'Demo Resort',
      travelDate: '2027-05-01',
      seatsOrRooms: '1 Villa',
      status: 'CONFIRMED',
      isDemo: true,
      details: {
        check_in: '2027-05-01T14:00:00+05:30',
        check_out: '2027-05-04T11:00:00+05:30',
        address: 'South Goa Beach Road',
      },
    });
    assert.equal(hotelEvents.length, 2);
    assert.equal(hotelEvents[0].uid, 'yatrasaathi-YS-HT-777-checkin@yatrasaathi.ai');
    assert.equal(hotelEvents[1].uid, 'yatrasaathi-YS-HT-777-checkout@yatrasaathi.ai');
    assert.ok(hotelEvents[0].googleCalendarUrl.startsWith('https://calendar.google.com/calendar/render?'));
    assert.ok(hotelEvents[0].title.startsWith('[DEMO] '));

    const ics = serializeIcsCalendar(hotelEvents, 'Test Trip');
    assert.ok(ics.includes('BEGIN:VCALENDAR'));
    assert.ok(ics.includes('VERSION:2.0'));
    assert.ok(ics.includes('UID:yatrasaathi-YS-HT-777-checkin@yatrasaathi.ai'));
    assert.ok(ics.includes('UID:yatrasaathi-YS-HT-777-checkout@yatrasaathi.ai'));
    assert.ok(ics.includes('BEGIN:VALARM'));
    assert.ok(ics.includes('END:VCALENDAR'));

    // Deterministic UIDs on repeat export prevent duplicate calendar entries
    const hotelEventsRepeat = buildCalendarEventsForBooking({
      reference: 'YS-HT-777',
      type: 'Resort',
      title: 'Lagoon Spa Resort',
      travelDate: '2027-05-01',
      status: 'CONFIRMED',
      details: {
        check_in: '2027-05-01T14:00:00+05:30',
        check_out: '2027-05-04T11:00:00+05:30',
      },
    });
    assert.equal(hotelEventsRepeat[0].uid, hotelEvents[0].uid);
    assert.equal(hotelEventsRepeat[1].uid, hotelEvents[1].uid);

    const gcalUrl = buildGoogleCalendarUrl({
      title: 'Test Flight',
      description: 'Ref: YS-FL-1',
      location: 'DEL',
      startsAt: new Date('2027-05-01T08:00:00Z'),
      endsAt: new Date('2027-05-01T10:30:00Z'),
    });
    assert.ok(gcalUrl.includes('dates=20270501T080000Z%2F20270501T103000Z'));
  });

  it('7. Signs, verifies, rejects tampering, and enforces persistent revocation & owner isolation on share links', async () => {
    const suffix = crypto.randomBytes(4).toString('hex');
    const [ownerUser] = await db
      .insert(users)
      .values({
        uid: `test-share-owner-${suffix}`,
        name: 'Share Owner Test',
        email: `share-owner-${suffix}@yatrasaathi.local`,
        avatarInitials: 'SO',
        role: 'traveler',
        memberSince: '2026',
      })
      .returning({ id: users.id, email: users.email });
    const [otherUser] = await db
      .insert(users)
      .values({
        uid: `test-share-other-${suffix}`,
        name: 'Share Other Test',
        email: `share-other-${suffix}@yatrasaathi.local`,
        avatarInitials: 'ST',
        role: 'traveler',
        memberSince: '2026',
      })
      .returning({ id: users.id, email: users.email });

    const created = createDocumentShareToken({
      ownerUserId: ownerUser.id,
      scope: 'booking',
      targetIds: ['00000000-0000-0000-0000-000000000001'],
      label: 'Test Share Link',
      ttlHours: 24,
    });

    const verified = verifyDocumentShareTokenSignature(created.token);
    assert.ok(verified);
    assert.equal(verified.jti, created.jti);
    assert.equal(verified.viewOnly, true);

    // Tampered token must fail signature check
    const [enc, sig] = created.token.split('.');
    const tampered = `${enc}.${sig.slice(0, -1)}${sig.endsWith('A') ? 'B' : 'A'}`;
    assert.equal(verifyDocumentShareTokenSignature(tampered), null);

    // Invalid token rejected cleanly by resolveSharedPayload
    const badResult = await resolveSharedPayload('not-a-valid-token');
    assert.equal(badResult.ok, false);
    if (!badResult.ok) assert.equal(badResult.status, 403);

    try {
      await recordShareCreated({
        ownerUserId: ownerUser.id,
        actorEmail: ownerUser.email,
        jti: created.jti,
        scope: 'booking',
        targetIds: ['00000000-0000-0000-0000-000000000001'],
        label: 'Test Share Link',
        expiresAt: created.expiresAt,
      });

      assert.equal(await isShareRevoked(created.jti), false);

      // Cross-user revocation attempt must be rejected
      const otherRevoke = await revokeShareByJti({
        ownerUserId: otherUser.id,
        actorEmail: otherUser.email,
        jti: created.jti,
      });
      assert.equal(otherRevoke, false);
      assert.equal(await isShareRevoked(created.jti), false);

      // Owner listing sees active share; other user sees zero
      const ownerShares = await listUserDocumentShares(ownerUser.id);
      assert.equal(ownerShares.length, 1);
      assert.equal(ownerShares[0].active, true);
      const otherShares = await listUserDocumentShares(otherUser.id);
      assert.equal(otherShares.length, 0);

      // Owner revocation succeeds and persists
      const ownerRevoke = await revokeShareByJti({
        ownerUserId: ownerUser.id,
        actorEmail: ownerUser.email,
        jti: created.jti,
      });
      assert.equal(ownerRevoke, true);
      assert.equal(await isShareRevoked(created.jti), true);

      const revokedResult = await resolveSharedPayload(created.token);
      assert.equal(revokedResult.ok, false);
      if (!revokedResult.ok) assert.equal(revokedResult.status, 410);
    } finally {
      await db
        .delete(auditLogs)
        .where(and(eq(auditLogs.module, 'DocumentShare'), eq(auditLogs.entityId, created.jti)));
      await db.delete(users).where(eq(users.id, ownerUser.id));
      await db.delete(users).where(eq(users.id, otherUser.id));
    }
  });

  it('8. Encodes strictly PII-free QR verification URLs', () => {
    const url = buildQrVerificationPayload('TKT-YS-SECURE99');
    assert.ok(url.includes('/tickets/verify/TKT-YS-SECURE99?sig='));
    assert.ok(!url.includes('@'));
    assert.ok(!url.toLowerCase().includes('aadhaar'));
    assert.ok(!url.toLowerCase().includes('passport'));
  });
});
