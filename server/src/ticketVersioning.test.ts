import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { describe, it } from 'node:test';
import { eq } from 'drizzle-orm';
import { db } from '../../src/db/index.ts';
import { auditLogs, bookingDocuments, bookings, notifications, tickets, users } from '../../src/db/schema.ts';
import {
  buildQrVerificationPayload,
  computeTicketVersionDiff,
  listTicketVersionHistory,
  loadTicketRenderData,
  reissueTicketForBooking,
  renderTicketPdfBuffer,
} from './services/ticketService.ts';

describe('Ticket Version History & Reissuance Tracking', () => {
  it('1. Computes accurate diffs between ticket snapshots', () => {
    const initialDiff = computeTicketVersionDiff(null, {
      seatsOrRooms: '12A',
      travelDateTime: '2027-04-01 08:30 IST',
      pnr: 'PNR1',
      eticketNumber: 'ETKT1',
      bookingStatus: 'TICKET_ISSUED',
      passengerCount: 1,
      guestCount: 0,
    });
    assert.deepEqual(initialDiff, ['Initial ticket version issued']);

    const diff = computeTicketVersionDiff(
      {
        seatsOrRooms: '12A',
        travelDateTime: '2027-04-01 08:30 IST',
        pnr: 'PNR1',
        eticketNumber: 'ETKT1',
        bookingStatus: 'TICKET_ISSUED',
        passengerCount: 1,
        guestCount: 0,
      },
      {
        seatsOrRooms: '14F',
        travelDateTime: '2027-04-01 10:15 IST',
        pnr: 'PNR1',
        eticketNumber: 'ETKT1',
        bookingStatus: 'TICKET_ISSUED',
        passengerCount: 1,
        guestCount: 0,
      }
    );
    assert.equal(diff.length, 2);
    assert.ok(diff[0].includes('12A → 14F'));
    assert.ok(diff[1].includes('2027-04-01 08:30 IST → 2027-04-01 10:15 IST'));
  });

  it('2. Renders valid PDFs for both active v2 and SUPERSEDED v1 tickets', async () => {
    const base = {
      ticketCode: 'TKT-FL-VER1OLD',
      bookingReference: 'YS-FL-VER1',
      category: 'Flight' as const,
      documentKind: 'FLIGHT_ETICKET' as const,
      issuerType: 'TRIPMATE_SUMMARY' as const,
      isDemo: true,
      title: 'Mumbai to Bengaluru',
      subtitle: 'Morning flight',
      travelDate: '2027-05-01',
      travelDateTime: '2027-05-01 07:00 IST',
      customerName: 'Test Passenger',
      providerName: 'Demo Air',
      pnr: null,
      eticketNumber: null,
      providerOrderRef: null,
      bookingStatus: 'SUPERSEDED',
      paymentStatus: 'CAPTURED',
      seatsOrRooms: '10B',
      cancellationPolicy: 'Standard demo policy.',
      details: {},
      fare: {
        baseAmountInr: 4000,
        taxAmountInr: 200,
        serviceFeeInr: 199,
        providerFeeInr: 0,
        discountAmountInr: 0,
        totalAmountInr: 4399,
        currency: 'INR',
      },
      passengers: [{ fullName: 'Test Passenger', passengerType: 'ADULT' }],
      guests: [],
      issuedAt: new Date().toISOString(),
      verificationUrl: buildQrVerificationPayload('TKT-FL-VER1OLD'),
      versionNumber: 1,
      ticketStatus: 'SUPERSEDED',
      reissueReason: 'Changed seat to 14A',
      supersededByTicketCode: 'TKT-FL-VER2NEW',
    };

    const oldPdf = await renderTicketPdfBuffer(base);
    assert.equal(oldPdf.buffer.subarray(0, 5).toString('utf8'), '%PDF-');
    assert.ok(oldPdf.sizeBytes > 1800);

    const newPdf = await renderTicketPdfBuffer({
      ...base,
      ticketCode: 'TKT-FL-VER2NEW',
      bookingStatus: 'TICKET_ISSUED',
      ticketStatus: 'ISSUED',
      versionNumber: 2,
      supersededByTicketCode: null,
    });
    assert.equal(newPdf.buffer.subarray(0, 5).toString('utf8'), '%PDF-');
    assert.notEqual(oldPdf.sha256Hash, newPdf.sha256Hash);
  });

  it('3. Tracks transactional reissue, idempotency deduplication, SUPERSEDED linkage, and audit logs', async () => {
    const suffix = crypto.randomBytes(4).toString('hex');
    const [testUser] = await db
      .insert(users)
      .values({
        uid: `test-ver-user-${suffix}`,
        email: `ver-${suffix}@yatrasaathi.local`,
        name: 'Version Test User',
        avatarInitials: 'VT',
        role: 'traveler',
        memberSince: '2026',
      })
      .returning();

    const [booking] = await db
      .insert(bookings)
      .values({
        userId: testUser.id,
        reference: `YS-VER-${suffix.toUpperCase()}`,
        type: 'Flight',
        title: 'DEL → GOI Test Flight',
        subtitle: 'Economy',
        provider: 'Demo Air',
        travelDate: '2027-06-15',
        travelDateTime: '2027-06-15 09:00 IST',
        customerName: 'Version Test User',
        travelers: 1,
        seatsOrRooms: '12A',
        status: 'TICKET_ISSUED',
        paymentStatus: 'CAPTURED',
        ticketStatus: 'TICKET_ISSUED',
        isDemo: true,
        baseAmountInr: '4500.00',
        taxAmountInr: '225.00',
        serviceFeeInr: '199.00',
        totalAmountInr: '4924.00',
        cancellationPolicy: 'Free cancellation up to 24h.',
      })
      .returning();

    const v1Code = `TKT-FL-V1${suffix.toUpperCase()}`;
    const [v1] = await db
      .insert(tickets)
      .values({
        ticketCode: v1Code,
        bookingId: booking.id,
        userId: testUser.id,
        documentKind: 'FLIGHT_ETICKET',
        issuerType: 'TRIPMATE_SUMMARY',
        verificationTokenHash: crypto.createHash('sha256').update('v1').digest('hex'),
        status: 'ISSUED',
        metadata: {
          versionNumber: 1,
          changeSummary: ['Initial ticket version issued'],
          snapshot: {
            seatsOrRooms: '12A',
            travelDateTime: '2027-06-15 09:00 IST',
            pnr: null,
            eticketNumber: null,
            bookingStatus: 'TICKET_ISSUED',
            passengerCount: 0,
            guestCount: 0,
          },
        },
      })
      .returning();

    try {
      const idemKey = `idem-reissue-${suffix}`;
      const r1 = await reissueTicketForBooking({
        bookingId: booking.id,
        actorUserId: testUser.id,
        actorEmail: testUser.email,
        reason: 'Passenger upgraded to seat 14F',
        seatsOrRooms: '14F',
        idempotencyKey: idemKey,
      });
      assert.equal(r1.ok, true);
      if (!r1.ok) return;
      assert.equal(r1.versionNumber, 2);
      assert.equal(r1.previousTicketCode, v1Code);
      assert.equal(r1.deduplicated, false);
      assert.ok(r1.changeSummary.some((c) => c.includes('12A → 14F')));

      // Duplicate retry with same idempotencyKey MUST NOT create v3
      const rDup = await reissueTicketForBooking({
        bookingId: booking.id,
        actorUserId: testUser.id,
        actorEmail: testUser.email,
        reason: 'Passenger upgraded to seat 14F',
        seatsOrRooms: '14F',
        idempotencyKey: idemKey,
      });
      assert.equal(rDup.ok, true);
      if (!rDup.ok) return;
      assert.equal(rDup.deduplicated, true);
      assert.equal(rDup.ticketCode, r1.ticketCode);
      assert.equal(rDup.versionNumber, 2);

      // Version history has exactly 2 rows: v2 ACTIVE, v1 SUPERSEDED
      const history = await listTicketVersionHistory(booking.id);
      assert.equal(history.length, 2);
      assert.equal(history[0].versionNumber, 2);
      assert.equal(history[0].isCurrent, true);
      assert.equal(history[0].previousTicketCode, v1Code);
      assert.equal(history[1].versionNumber, 1);
      assert.equal(history[1].isSuperseded, true);
      assert.equal(history[1].supersededByTicketCode, r1.ticketCode);
      assert.ok(history[1].voidedAt);

      // Loading historical v1 PDF data keeps its original snapshot seat (12A) and SUPERSEDED status
      const v1Data = await loadTicketRenderData(booking.id, 'auto', v1Code);
      assert.ok(v1Data);
      assert.equal(v1Data.ticketStatus, 'SUPERSEDED');
      assert.equal(v1Data.seatsOrRooms, '12A');
      assert.equal(v1Data.supersededByTicketCode, r1.ticketCode);

      // Loading default (active) PDF data gets v2 seat (14F)
      const v2Data = await loadTicketRenderData(booking.id, 'auto');
      assert.ok(v2Data);
      assert.equal(v2Data.ticketStatus, 'ISSUED');
      assert.equal(v2Data.seatsOrRooms, '14F');
      assert.equal(v2Data.versionNumber, 2);
      assert.ok(v1.id !== v2Data.ticketCode);

      // Audit log recorded
      const audits = await db.select().from(auditLogs).where(eq(auditLogs.entityId, r1.ticketId));
      assert.equal(audits.length, 1);
      assert.equal(audits[0].action, 'TICKET_REISSUED');
    } finally {
      await db.delete(auditLogs).where(eq(auditLogs.actorUserId, testUser.id));
      await db.delete(notifications).where(eq(notifications.userId, testUser.id));
      await db.delete(bookingDocuments).where(eq(bookingDocuments.bookingId, booking.id));
      await db.delete(tickets).where(eq(tickets.bookingId, booking.id));
      await db.delete(bookings).where(eq(bookings.id, booking.id));
      await db.delete(users).where(eq(users.id, testUser.id));
    }
  });
});
