import crypto from 'node:crypto';
import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import { and, eq, desc } from 'drizzle-orm';
import { db } from '../../../src/db/index.ts';
import {
  auditLogs,
  bookings,
  bookingPassengers,
  bookingGuests,
  notifications,
  payments,
  providerBookings,
  tickets,
  bookingDocuments,
  invoices,
} from '../../../src/db/schema.ts';
import { env } from '../config/env.ts';
import {
  computeShortQrSignature,
  documentKindForCategory,
  generateTicketCode,
  hashVerificationToken,
  normalizeBookingCategory,
  type BookingCategory,
  type TicketDesignTheme,
  type TicketDocumentKind,
} from '../utils/bookingState.ts';

export interface TicketRenderData {
  ticketCode: string;
  bookingReference: string;
  category: BookingCategory;
  documentKind: TicketDocumentKind;
  issuerType: 'OFFICIAL_PROVIDER' | 'TRIPMATE_SUMMARY';
  isDemo?: boolean;
  title: string;
  subtitle: string;
  travelDate: string;
  travelDateTime: string;
  customerName: string;
  providerName: string;
  pnr: string | null;
  eticketNumber: string | null;
  providerOrderRef: string | null;
  bookingStatus: string;
  paymentStatus: string;
  seatsOrRooms: string;
  cancellationPolicy: string;
  details: Record<string, string>;
  fare: {
    baseAmountInr: number;
    taxAmountInr: number;
    serviceFeeInr: number;
    providerFeeInr: number;
    discountAmountInr: number;
    totalAmountInr: number;
    currency: string;
  };
  passengers: Array<{
    fullName: string;
    passengerType: string;
    age?: number | null;
    gender?: string;
    assignedSeatOrBerth?: string;
    seatPreference?: string;
    mealPreference?: string;
    baggageSelection?: string;
    idDocType?: string;
    idDocLast4?: string;
  }>;
  guests: Array<{
    fullName: string;
    roomNumberLabel: string;
    roomCategory?: string;
    guestType: string;
    isPrimaryGuest: boolean;
    specialRequests?: string;
  }>;
  issuedAt: string;
  verificationUrl: string;
  theme?: TicketDesignTheme;
  versionNumber?: number;
  ticketStatus?: string;
  reissueReason?: string | null;
  supersededByTicketCode?: string | null;
  voidedAt?: string | null;
}

export interface TicketVersionSnapshot {
  seatsOrRooms: string;
  travelDateTime: string;
  pnr: string | null;
  eticketNumber: string | null;
  bookingStatus: string;
  passengerCount: number;
  guestCount: number;
}

export interface TicketVersionEntry {
  id: string;
  ticketCode: string;
  versionNumber: number;
  status: string;
  isCurrent: boolean;
  isSuperseded: boolean;
  documentKind: string;
  issuerType: string;
  pnr: string | null;
  eticketNumber: string | null;
  issuedAt: string;
  voidedAt: string | null;
  reissueReason: string | null;
  reissuedByEmail: string | null;
  previousTicketCode: string | null;
  supersededByTicketCode: string | null;
  changeSummary: string[];
  snapshot: TicketVersionSnapshot | null;
}

export function computeTicketVersionDiff(
  prev: Partial<TicketVersionSnapshot> | null | undefined,
  next: TicketVersionSnapshot
): string[] {
  if (!prev) return ['Initial ticket version issued'];
  const changes: string[] = [];
  if ((prev.seatsOrRooms ?? '') !== (next.seatsOrRooms ?? '')) {
    changes.push(`Seat/Room: ${prev.seatsOrRooms || 'Unassigned'} → ${next.seatsOrRooms || 'Unassigned'}`);
  }
  if ((prev.travelDateTime ?? '') !== (next.travelDateTime ?? '')) {
    changes.push(`Schedule: ${prev.travelDateTime || 'TBD'} → ${next.travelDateTime || 'TBD'}`);
  }
  if ((prev.pnr ?? null) !== (next.pnr ?? null)) {
    changes.push(`PNR: ${prev.pnr || 'Pending'} → ${next.pnr || 'Pending'}`);
  }
  if ((prev.eticketNumber ?? null) !== (next.eticketNumber ?? null)) {
    changes.push(`E-Ticket #: ${prev.eticketNumber || 'Pending'} → ${next.eticketNumber || 'Pending'}`);
  }
  if ((prev.bookingStatus ?? '') !== (next.bookingStatus ?? '')) {
    changes.push(`Booking Status: ${prev.bookingStatus || '—'} → ${next.bookingStatus}`);
  }
  if (typeof prev.passengerCount === 'number' && prev.passengerCount !== next.passengerCount) {
    changes.push(`Passengers: ${prev.passengerCount} → ${next.passengerCount}`);
  }
  if (typeof prev.guestCount === 'number' && prev.guestCount !== next.guestCount) {
    changes.push(`Guests: ${prev.guestCount} → ${next.guestCount}`);
  }
  return changes.length > 0 ? changes : ['Document reissued with refreshed verification QR'];
}

const DOC_TITLE_MAP: Record<TicketDocumentKind, string> = {
  FLIGHT_ETICKET: 'Flight E-Ticket & Travel Itinerary',
  TRAIN_SUMMARY: 'Railway Booking Summary (IRCTC-Inspired Layout)',
  BUS_TICKET: 'Bus Ticket & Boarding Summary',
  HOTEL_VOUCHER: 'YatraSaathi AI — Hotel Booking Confirmation Voucher',
  RESORT_VOUCHER: 'YatraSaathi AI — Resort Booking Confirmation Voucher',
  HOMESTAY_VOUCHER: 'YatraSaathi AI — Homestay Confirmation Voucher',
  FERRY_TICKET: 'Ferry Ticket & Terminal Boarding Summary',
  CRUISE_TICKET: 'Cruise Voyage Ticket & Cabin Summary',
  CAR_VOUCHER: 'Car Rental Reservation Voucher',
  TAXI_VOUCHER: 'Taxi & Transfer Confirmation Voucher',
  TOUR_VOUCHER: 'Tour Package Confirmation Voucher',
  ACTIVITY_VOUCHER: 'Activity & Experience Confirmation Voucher',
};

type ResolvedThemePalette = {
  name: Exclude<TicketDesignTheme, 'auto'>;
  headerBg: string;
  accent: string;
  accentSoft: string;
  border: string;
  labelColor: string;
  subText: string;
  tagline: string;
};

const THEME_PALETTES: Record<Exclude<TicketDesignTheme, 'auto'>, ResolvedThemePalette> = {
  yatrasaathi: {
    name: 'yatrasaathi',
    headerBg: '#0B1F3A',
    accent: '#C28B2C',
    accentSoft: '#F8F4EC',
    border: '#CBD5E1',
    labelColor: '#1D4ED8',
    subText: '#CBD5E1',
    tagline: 'YatraSaathi AI • Intelligent Travel Platform',
  },
  airline: {
    name: 'airline',
    headerBg: '#0F2942',
    accent: '#0284C7',
    accentSoft: '#F0F9FF',
    border: '#BAE6FD',
    labelColor: '#0369A1',
    subText: '#BAE6FD',
    tagline: 'Airline-Style E-Ticket Itinerary',
  },
  rail: {
    name: 'rail',
    headerBg: '#1E293B',
    accent: '#4F46E5',
    accentSoft: '#EEF2FF',
    border: '#C7D2FE',
    labelColor: '#4338CA',
    subText: '#C7D2FE',
    tagline: 'Railway Reservation Summary Grid',
  },
  hotel: {
    name: 'hotel',
    headerBg: '#0F3D3E',
    accent: '#0F766E',
    accentSoft: '#F0FDFA',
    border: '#99F6E4',
    labelColor: '#0F766E',
    subText: '#CCFBF1',
    tagline: 'Hospitality Stay Confirmation Voucher',
  },
  minimal: {
    name: 'minimal',
    headerBg: '#18181B',
    accent: '#52525B',
    accentSoft: '#FAFAFA',
    border: '#E4E4E7',
    labelColor: '#27272A',
    subText: '#D4D4D8',
    tagline: 'Minimal Digital Travel Document',
  },
};

const NAVY = '#0B1F3A';
const SLATE = '#475569';
const BORDER = '#CBD5E1';
const BG_LIGHT = '#F7F9FC';
const WARN_BG = '#FEF3C7';
const WARN_TEXT = '#92400E';
const OK_BG = '#DCFCE7';
const OK_TEXT = '#166534';

function isStayCategory(category: BookingCategory): boolean {
  return category === 'Hotel' || category === 'Resort' || category === 'Homestay';
}

export function resolveTicketTheme(
  requested: TicketDesignTheme | string | undefined,
  category: BookingCategory
): ResolvedThemePalette {
  const norm = String(requested ?? 'auto').trim().toLowerCase() as TicketDesignTheme;
  if (norm && norm !== 'auto' && norm in THEME_PALETTES) {
    return THEME_PALETTES[norm as Exclude<TicketDesignTheme, 'auto'>];
  }
  if (category === 'Flight') return THEME_PALETTES.airline;
  if (category === 'Train') return THEME_PALETTES.rail;
  if (isStayCategory(category)) return THEME_PALETTES.hotel;
  return THEME_PALETTES.yatrasaathi;
}

function formatMoney(value: number, currency = 'INR'): string {
  const code = (currency || 'INR').toUpperCase();
  const locale = code === 'INR' ? 'en-IN' : 'en-US';
  return `${code} ${Number(value || 0).toLocaleString(locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function buildQrVerificationPayload(ticketCode: string): string {
  const sig = computeShortQrSignature(ticketCode);
  const base = env.appUrl.replace(/\/+$/, '');
  // Strictly PII-free verification URL containing only ticketCode + short HMAC signature
  return `${base}/tickets/verify/${encodeURIComponent(ticketCode)}?sig=${encodeURIComponent(sig)}`;
}

async function generateQrBuffer(payload: string): Promise<Buffer> {
  return QRCode.toBuffer(payload, {
    type: 'png',
    errorCorrectionLevel: 'M',
    margin: 1,
    width: 160,
    color: { dark: NAVY, light: '#FFFFFF' },
  });
}

function collectPdfBuffer(
  buildFn: (doc: PDFKit.PDFDocument) => void,
  footerLabel = 'YatraSaathi AI Support • Keep this reference handy during check-in / boarding.'
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 40, compress: true, bufferPages: true });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    buildFn(doc);

    // Stamp consistent footer & Page X of Y across all buffered pages
    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i += 1) {
      doc.switchToPage(i);
      const pageW = doc.page.width - 80;
      const lineY = doc.page.height - 46;
      doc.save();
      doc.moveTo(40, lineY).lineTo(doc.page.width - 40, lineY).lineWidth(0.6).stroke(BORDER);
      doc.fillColor(SLATE).font('Helvetica').fontSize(7).text(footerLabel, 40, lineY + 8, {
        width: pageW - 90,
      });
      doc.fillColor(SLATE).font('Helvetica-Bold').fontSize(7).text(
        `Page ${i + 1} of ${range.count}`,
        doc.page.width - 125,
        lineY + 8,
        { width: 85, align: 'right' }
      );
      doc.restore();
    }

    doc.end();
  });
}

function ensureSpace(doc: PDFKit.PDFDocument, currentY: number, neededHeight: number): number {
  if (currentY + neededHeight > doc.page.height - 68) {
    doc.addPage();
    return 44;
  }
  return currentY;
}

function drawLabeledBox(
  doc: PDFKit.PDFDocument,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  value: string,
  bgColor = BG_LIGHT,
  borderColor = BORDER
): void {
  doc.save();
  doc.roundedRect(x, y, w, h, 4).fillAndStroke(bgColor, borderColor);
  doc.fillColor(SLATE).font('Helvetica-Bold').fontSize(6.8).text(label.toUpperCase(), x + 8, y + 6, {
    width: w - 16,
  });
  doc.fillColor(NAVY).font('Helvetica-Bold').fontSize(9.2).text(value || 'Not supplied', x + 8, y + 18, {
    width: w - 16,
    ellipsis: true,
  });
  doc.restore();
}

export async function renderTicketPdfBuffer(data: TicketRenderData): Promise<{
  buffer: Buffer;
  sha256Hash: string;
  sizeBytes: number;
  filename: string;
  themeUsed: Exclude<TicketDesignTheme, 'auto'>;
}> {
  const palette = resolveTicketTheme(data.theme, data.category);
  const qrBuffer = await generateQrBuffer(data.verificationUrl);
  const heading = DOC_TITLE_MAP[data.documentKind] ?? 'YatraSaathi AI Booking Document';
  const isOfficial = data.issuerType === 'OFFICIAL_PROVIDER';
  const isStay = isStayCategory(data.category);
  const currency = data.fare.currency || 'INR';

  const buffer = await collectPdfBuffer(
    (doc) => {
      const pageW = doc.page.width - 80;

      // Branded Header Band
      doc.rect(0, 0, doc.page.width, 86).fill(palette.headerBg);
      doc.rect(0, 86, doc.page.width, 4).fill(palette.accent);
      doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(19).text('YatraSaathi AI', 40, 20);
      doc.fillColor(palette.subText).font('Helvetica').fontSize(9.5).text(heading, 40, 44, {
        width: pageW - 190,
      });
      doc.fillColor('#F8FAFC').font('Helvetica-Bold').fontSize(7.5).text(
        isOfficial
          ? `OFFICIAL PROVIDER-ISSUED • ${palette.tagline}`
          : `YATRASAATHI SUMMARY • ${palette.tagline}`,
        40,
        62,
        { width: pageW - 190 }
      );

      // Status Pill Top Right
      const badgeColor = data.isDemo ? '#FEF3C7' : isOfficial ? OK_BG : WARN_BG;
      const badgeText = data.isDemo ? '#92400E' : isOfficial ? OK_TEXT : WARN_TEXT;
      doc.roundedRect(doc.page.width - 215, 22, 175, 26, 4).fill(badgeColor);
      doc.fillColor(badgeText).font('Helvetica-Bold').fontSize(8).text(
        data.isDemo ? `DEMO • ${data.bookingStatus}` : `STATUS: ${data.bookingStatus}`,
        doc.page.width - 209,
        31,
        { width: 163, align: 'center' }
      );

      const isSuperseded = data.ticketStatus === 'SUPERSEDED';
      const versionLabel = `v${Math.max(1, data.versionNumber ?? 1)}`;
      doc.fillColor(palette.subText).font('Helvetica').fontSize(7).text(
        `Version: ${versionLabel}  •  Theme: ${palette.name.toUpperCase()}`,
        doc.page.width - 215,
        55,
        { width: 175, align: 'right' }
      );

      let y = 104;

      // SUPERSEDED Watermark & Warning Banner (never let old PDF pass as valid)
      if (isSuperseded) {
        doc.save();
        doc.translate(doc.page.width / 2, doc.page.height / 2);
        doc.rotate(-34);
        doc.fillColor('#DC2626').opacity(0.09).font('Helvetica-Bold').fontSize(54).text(
          'SUPERSEDED',
          -220,
          -24,
          { width: 440, align: 'center' }
        );
        doc.restore();

        doc.roundedRect(40, y, pageW, 38, 4).fillAndStroke('#FEE2E2', '#DC2626');
        doc.fillColor('#991B1B').font('Helvetica-Bold').fontSize(8.2).text(
          `SUPERSEDED DOCUMENT (${versionLabel}) — DO NOT USE FOR BOARDING OR CHECK-IN.`,
          50,
          y + 8,
          { width: pageW - 20 }
        );
        doc.font('Helvetica').fontSize(7.4).text(
          data.supersededByTicketCode
            ? `Replaced by active ticket version ${data.supersededByTicketCode}${data.reissueReason ? ` • Reason: ${data.reissueReason}` : ''}.`
            : 'A newer version of this ticket has been issued. Download the latest version from your Travel Wallet.',
          50,
          y + 21,
          { width: pageW - 20 }
        );
        y += 48;
      }

      // Honest Issuer / Demo / Category Disclaimers
      if (data.isDemo) {
        doc.roundedRect(40, y, pageW, 30, 4).fillAndStroke('#FEF3C7', '#D97706');
        doc.fillColor('#92400E').font('Helvetica-Bold').fontSize(8).text(
          'DEMO / SANDBOX BOOKING — NOT A REAL RESERVATION OR OFFICIAL CARRIER TICKET. No live seat, room, or PNR was booked.',
          50,
          y + 10,
          { width: pageW - 20 }
        );
        y += 40;
      } else if (data.documentKind === 'TRAIN_SUMMARY' && !isOfficial) {
        doc.roundedRect(40, y, pageW, 38, 4).fillAndStroke(WARN_BG, '#F59E0B');
        doc.fillColor(WARN_TEXT).font('Helvetica-Bold').fontSize(8.2).text(
          'IMPORTANT NOTICE: YatraSaathi AI railway booking summary only — NOT an official Indian Railways / IRCTC travel ticket.',
          50,
          y + 8,
          { width: pageW - 20 }
        );
        doc.font('Helvetica').fontSize(7.4).text(
          'Valid boarding requires an official ticket issued directly by IRCTC or an authorized Indian Railways partner.',
          50,
          y + 21,
          { width: pageW - 20 }
        );
        y += 48;
      } else if (data.category === 'Flight') {
        doc.roundedRect(40, y, pageW, 26, 4).fillAndStroke(palette.accentSoft, palette.border);
        doc.fillColor(palette.labelColor).font('Helvetica-Bold').fontSize(7.6).text(
          'E-TICKET NOTICE: This itinerary is NOT an official boarding pass. Complete airline web or airport check-in to obtain your boarding pass.',
          50,
          y + 9,
          { width: pageW - 20 }
        );
        y += 35;
      } else if (!isOfficial) {
        doc.roundedRect(40, y, pageW, 26, 4).fillAndStroke(WARN_BG, '#F59E0B');
        doc.fillColor(WARN_TEXT).font('Helvetica-Bold').fontSize(7.6).text(
          'ISSUER NOTICE: YatraSaathi AI Booking Summary. Confirm official credentials directly with the operator or property.',
          50,
          y + 9,
          { width: pageW - 20 }
        );
        y += 35;
      }

      // Reference Grid + PII-free QR Verification Box
      const leftW = pageW - 118;
      drawLabeledBox(doc, 40, y, leftW / 2 - 4, 38, 'Booking Reference', data.bookingReference, palette.accentSoft, palette.border);
      drawLabeledBox(doc, 40 + leftW / 2 + 4, y, leftW / 2 - 4, 38, 'Ticket / Voucher Code', data.ticketCode, palette.accentSoft, palette.border);
      drawLabeledBox(
        doc,
        40,
        y + 44,
        leftW / 2 - 4,
        38,
        isStay ? 'Property Confirmation #' : 'Provider PNR / Confirmation',
        data.pnr || 'Pending provider assignment'
      );
      drawLabeledBox(
        doc,
        40 + leftW / 2 + 4,
        y + 44,
        leftW / 2 - 4,
        38,
        data.category === 'Flight' ? 'E-Ticket Number' : 'Provider Order Ref',
        data.eticketNumber || data.providerOrderRef || 'Pending provider assignment'
      );

      // QR Code Block (strictly PII-free URL)
      doc.roundedRect(40 + leftW + 10, y, 108, 82, 4).fillAndStroke('#FFFFFF', palette.border);
      doc.image(qrBuffer, 40 + leftW + 24, y + 4, { width: 62, height: 62 });
      doc.fillColor(SLATE).font('Helvetica-Bold').fontSize(6.2).text(
        'YatraSaathi Verify',
        40 + leftW + 12,
        y + 68,
        { width: 104, align: 'center' }
      );
      doc.fillColor(SLATE).font('Helvetica').fontSize(5.5).text(
        'No PII encoded',
        40 + leftW + 12,
        y + 75,
        { width: 104, align: 'center' }
      );

      y += 96;

      // Itinerary / Stay Details Card
      doc.fillColor(palette.labelColor).font('Helvetica-Bold').fontSize(9.5).text(
        isStay ? 'PROPERTY & RESERVATION DETAILS' : 'ITINERARY & SERVICE DETAILS',
        40,
        y
      );
      y += 14;
      doc.roundedRect(40, y, pageW, 66, 4).fillAndStroke('#FFFFFF', palette.border);
      doc.fillColor(NAVY).font('Helvetica-Bold').fontSize(12.5).text(data.title, 50, y + 10, { width: pageW - 20 });
      doc.fillColor(SLATE).font('Helvetica').fontSize(9).text(data.subtitle || `${data.category} reservation`, 50, y + 28, {
        width: pageW - 20,
      });
      doc.fillColor(NAVY).font('Helvetica-Bold').fontSize(8.2).text(
        `Provider: ${data.providerName}   |   Date/Time: ${data.travelDateTime || data.travelDate}   |   ${isStay ? 'Room(s)' : 'Seat/Class'}: ${data.seatsOrRooms || 'Not assigned yet'}`,
        50,
        y + 47,
        { width: pageW - 20 }
      );
      y += 78;

      // Category-specific extra detail fields (redacts any secret/card/PAN keys)
      const detailEntries = Object.entries(data.details ?? {})
        .filter(([k, v]) => k && v && !/secret|token|password|card|cvv|pan|aadhaar|upi|pin/i.test(k))
        .slice(0, 12);
      if (detailEntries.length > 0) {
        const colW = pageW / 2 - 4;
        for (let idx = 0; idx < detailEntries.length; idx += 2) {
          y = ensureSpace(doc, y, 42);
          const pair = detailEntries.slice(idx, idx + 2);
          pair.forEach(([k, v], col) => {
            drawLabeledBox(
              doc,
              40 + col * (colW + 8),
              y,
              colW,
              32,
              k.replace(/[_-]+/g, ' '),
              String(v)
            );
          });
          y += 38;
        }
        y += 6;
      }

      // Dedicated Stay Instructions / Amenities Block for Hotels, Resorts & Homestays
      if (isStay) {
        y = ensureSpace(doc, y, 68);
        doc.fillColor(palette.labelColor).font('Helvetica-Bold').fontSize(9.5).text(
          'CHECK-IN INSTRUCTIONS & PROPERTY RULES',
          40,
          y
        );
        y += 13;
        doc.roundedRect(40, y, pageW, 48, 4).fillAndStroke(palette.accentSoft, palette.border);
        const checkInOut =
          data.details['check_in'] || data.details['checkIn']
            ? `Check-in: ${data.details['check_in'] ?? data.details['checkIn']}   |   Check-out: ${data.details['check_out'] ?? data.details['checkOut'] ?? 'As per property policy'}`
            : 'Carry a valid government-issued photo ID for every adult guest at check-in.';
        const rules =
          data.details['house_rules'] ||
          data.details['hotel_rules'] ||
          'Early check-in and late check-out are subject to availability. Smoking, pets, and visitor rules follow property policy.';
        doc.fillColor(NAVY).font('Helvetica-Bold').fontSize(7.8).text(checkInOut, 50, y + 8, { width: pageW - 20 });
        doc.fillColor(SLATE).font('Helvetica').fontSize(7.4).text(rules, 50, y + 22, { width: pageW - 20 });
        y += 58;
      }

      // Passengers / Guests Section
      y = ensureSpace(doc, y, 64);
      doc.fillColor(palette.labelColor).font('Helvetica-Bold').fontSize(9.5).text(
        isStay ? 'GUEST & ROOM ASSIGNMENT' : 'PASSENGER DETAILS',
        40,
        y
      );
      y += 14;

      if (isStay && data.guests.length > 0) {
        for (const g of data.guests) {
          y = ensureSpace(doc, y, 30);
          doc.roundedRect(40, y, pageW, 25, 3).fillAndStroke(BG_LIGHT, BORDER);
          doc.fillColor(NAVY).font('Helvetica-Bold').fontSize(8.2).text(
            `${g.fullName} (${g.guestType}${g.isPrimaryGuest ? ' • Primary' : ''})`,
            48,
            y + 7,
            { width: 225 }
          );
          doc.fillColor(SLATE).font('Helvetica').fontSize(7.8).text(
            `${g.roomNumberLabel}${g.roomCategory ? ` — ${g.roomCategory}` : ''}${g.specialRequests ? ` • Note: ${g.specialRequests}` : ''}`,
            280,
            y + 7,
            { width: pageW - 248 }
          );
          y += 29;
        }
      } else if (data.passengers.length > 0) {
        for (const p of data.passengers) {
          y = ensureSpace(doc, y, 30);
          doc.roundedRect(40, y, pageW, 25, 3).fillAndStroke(BG_LIGHT, BORDER);
          doc.fillColor(NAVY).font('Helvetica-Bold').fontSize(8.2).text(
            `${p.fullName} (${p.passengerType}${p.age ? `, ${p.age}y` : ''})`,
            48,
            y + 7,
            { width: 210 }
          );
          doc.fillColor(SLATE).font('Helvetica').fontSize(7.5).text(
            `Seat/Berth: ${p.assignedSeatOrBerth || p.seatPreference || 'Pending'}  |  Meal: ${p.mealPreference || 'Standard'}  |  Baggage: ${p.baggageSelection || 'Standard'}  |  ID: ${p.idDocType ? `${p.idDocType} ••••${p.idDocLast4}` : 'Valid ID'}`,
            262,
            y + 8,
            { width: pageW - 230 }
          );
          y += 29;
        }
      } else {
        doc.roundedRect(40, y, pageW, 25, 3).fillAndStroke(BG_LIGHT, BORDER);
        doc.fillColor(NAVY).font('Helvetica').fontSize(8.2).text(`Primary Traveler: ${data.customerName}`, 48, y + 7);
        y += 29;
      }

      y += 8;

      // Fare Breakdown Summary
      y = ensureSpace(doc, y, 136);
      doc.fillColor(palette.labelColor).font('Helvetica-Bold').fontSize(9.5).text('FARE & PAYMENT SUMMARY', 40, y);
      y += 14;
      const fareRows: Array<[string, string]> = [
        ['Base Fare / Room Charges', formatMoney(data.fare.baseAmountInr, currency)],
        ['Taxes & Applicable Fees', formatMoney(data.fare.taxAmountInr, currency)],
        ['YatraSaathi Service Fee', formatMoney(data.fare.serviceFeeInr, currency)],
        ['Provider / Operator Fee', formatMoney(data.fare.providerFeeInr, currency)],
        ['Discount', data.fare.discountAmountInr > 0 ? `- ${formatMoney(data.fare.discountAmountInr, currency)}` : formatMoney(0, currency)],
        ['Total Amount', formatMoney(data.fare.totalAmountInr, currency)],
      ];
      doc.roundedRect(40, y, pageW, fareRows.length * 18 + 10, 4).fillAndStroke('#FFFFFF', palette.border);
      fareRows.forEach(([label, val], idx) => {
        const ry = y + 6 + idx * 18;
        const isTotal = idx === fareRows.length - 1;
        doc.fillColor(isTotal ? NAVY : SLATE).font(isTotal ? 'Helvetica-Bold' : 'Helvetica').fontSize(isTotal ? 9.5 : 8.3);
        doc.text(label, 50, ry, { width: 240 });
        doc.text(val, pageW - 140, ry, { width: 170, align: 'right' });
      });
      y += fareRows.length * 18 + 18;

      // Cancellation Policy & Verification Metadata
      y = ensureSpace(doc, y, 66);
      doc.fillColor(palette.labelColor).font('Helvetica-Bold').fontSize(9).text(
        'CANCELLATION POLICY & VERIFICATION',
        40,
        y
      );
      y += 12;
      doc.fillColor(SLATE).font('Helvetica').fontSize(7.8).text(
        data.cancellationPolicy || 'Standard provider cancellation and refund policies apply.',
        40,
        y,
        { width: pageW }
      );
      y += 28;
      doc.fillColor(SLATE).font('Helvetica').fontSize(7.3).text(
        `Payment Status: ${data.paymentStatus}   |   Issued: ${new Date(data.issuedAt).toUTCString()}   |   Verify: YatraSaathi AI QR checks document authenticity only (separate from carrier/property verification).`,
        40,
        y,
        { width: pageW }
      );
    },
    'YatraSaathi AI Support • Present official carrier/property credentials when requested. No raw payment or ID secrets stored.'
  );

  const sha256Hash = crypto.createHash('sha256').update(buffer).digest('hex');
  const safeRef = data.bookingReference.replace(/[^A-Za-z0-9_-]/g, '');
  return {
    buffer,
    sha256Hash,
    sizeBytes: buffer.length,
    filename: `YatraSaathi-${data.documentKind}-${safeRef}.pdf`,
    themeUsed: palette.name,
  };
}

export async function renderInvoicePdfBuffer(params: {
  invoiceNumber: string;
  bookingReference: string;
  paymentReference: string;
  razorpayPaymentId: string | null;
  customerName: string;
  title: string;
  category: string;
  paymentMethod: string;
  status: string;
  baseAmountInr: number;
  taxAmountInr: number;
  serviceFeeInr: number;
  providerFeeInr: number;
  discountAmountInr: number;
  totalAmountInr: number;
  refundedAmountInr: number;
  currency?: string;
  issuedAt: string;
  docVariant?: 'receipt' | 'tax_invoice';
  gstin?: string | null;
}): Promise<{ buffer: Buffer; sha256Hash: string; sizeBytes: number; filename: string }> {
  const variant = params.docVariant ?? 'receipt';
  const currency = params.currency || 'INR';
  const isTaxInvoice = variant === 'tax_invoice' && Boolean(params.gstin?.trim());
  const docHeading = isTaxInvoice
    ? 'Tax Invoice'
    : variant === 'tax_invoice'
    ? 'Booking Payment Summary (Tax Registration Not Configured)'
    : 'Payment Receipt';

  const buffer = await collectPdfBuffer(
    (doc) => {
      const pageW = doc.page.width - 80;
      doc.rect(0, 0, doc.page.width, 76).fill(NAVY);
      doc.rect(0, 76, doc.page.width, 3).fill('#C28B2C');
      doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(18).text('YatraSaathi AI', 40, 20);
      doc.fillColor('#CBD5E1').font('Helvetica').fontSize(9.5).text(docHeading, 40, 44);
      doc.fillColor('#FDE68A').font('Helvetica-Bold').fontSize(8.5).text(params.invoiceNumber, doc.page.width - 235, 30, {
        width: 195,
        align: 'right',
      });

      let y = 96;
      if (variant === 'tax_invoice' && !params.gstin?.trim()) {
        doc.roundedRect(40, y, pageW, 28, 4).fillAndStroke(WARN_BG, '#F59E0B');
        doc.fillColor(WARN_TEXT).font('Helvetica-Bold').fontSize(7.6).text(
          'TAX INVOICE NOTE: GSTIN / statutory tax registration is not configured for this workspace. This document serves as a payment summary only.',
          50,
          y + 9,
          { width: pageW - 20 }
        );
        y += 38;
      }

      drawLabeledBox(doc, 40, y, pageW / 2 - 4, 38, 'Booking Reference', params.bookingReference);
      drawLabeledBox(doc, 40 + pageW / 2 + 4, y, pageW / 2 - 4, 38, 'Payment Reference', params.paymentReference || 'N/A');
      y += 46;
      drawLabeledBox(doc, 40, y, pageW / 2 - 4, 38, 'Gateway Payment ID', params.razorpayPaymentId || 'Not supplied / Sandbox');
      drawLabeledBox(doc, 40 + pageW / 2 + 4, y, pageW / 2 - 4, 38, 'Payment Status', params.status);
      y += 52;

      doc.fillColor(NAVY).font('Helvetica-Bold').fontSize(10).text(`Billed To: ${params.customerName}`, 40, y);
      y += 14;
      doc.fillColor(SLATE).font('Helvetica').fontSize(9).text(
        `Service: ${params.title} (${params.category})   |   Method: ${params.paymentMethod}${params.gstin ? `   |   GSTIN: ${params.gstin}` : ''}`,
        40,
        y,
        { width: pageW }
      );
      y += 24;

      const rows: Array<[string, string]> = [
        ['Base Amount', formatMoney(params.baseAmountInr, currency)],
        ['Taxes & Applicable Charges', formatMoney(params.taxAmountInr, currency)],
        ['YatraSaathi Service Fee', formatMoney(params.serviceFeeInr, currency)],
        ['Provider Fee', formatMoney(params.providerFeeInr, currency)],
        ['Discount Applied', params.discountAmountInr > 0 ? `- ${formatMoney(params.discountAmountInr, currency)}` : formatMoney(0, currency)],
        ['Total Paid', formatMoney(params.totalAmountInr, currency)],
        ...(params.refundedAmountInr > 0 ? [['Refunded Amount', `- ${formatMoney(params.refundedAmountInr, currency)}`] as [string, string]] : []),
      ];
      doc.roundedRect(40, y, pageW, rows.length * 20 + 12, 4).fillAndStroke(BG_LIGHT, BORDER);
      rows.forEach(([label, val], idx) => {
        const ry = y + 8 + idx * 20;
        const isTotal = label === 'Total Paid';
        doc.fillColor(isTotal ? NAVY : SLATE).font(isTotal ? 'Helvetica-Bold' : 'Helvetica').fontSize(isTotal ? 10 : 9);
        doc.text(label, 52, ry, { width: 220 });
        doc.text(val, pageW - 140, ry, { width: 170, align: 'right' });
      });
      y += rows.length * 20 + 28;

      doc.fillColor(SLATE).font('Helvetica').fontSize(7.8).text(
        `Issued: ${new Date(params.issuedAt).toUTCString()}\nComputer-generated document from YatraSaathi AI. Raw card numbers, CVVs, UPI PINs, and bank passwords are never stored.`,
        40,
        y,
        { width: pageW }
      );
    },
    'YatraSaathi AI Billing & Receipts • Separate from official carrier tickets and hotel confirmation vouchers.'
  );

  const sha256Hash = crypto.createHash('sha256').update(buffer).digest('hex');
  const safeInv = params.invoiceNumber.replace(/[^A-Za-z0-9_-]/g, '');
  const prefix = variant === 'tax_invoice' ? 'YatraSaathi-Invoice' : 'YatraSaathi-Receipt';
  return {
    buffer,
    sha256Hash,
    sizeBytes: buffer.length,
    filename: `${prefix}-${safeInv}.pdf`,
  };
}

/**
 * Strictly issues a ticket/voucher record ONLY when the booking has been
 * confirmed with an authorized provider (never fabricates fake confirmations).
 */
export async function issueTicketForConfirmedBooking(bookingId: string): Promise<
  | { ok: true; ticketId: string; ticketCode: string; issuerType: 'OFFICIAL_PROVIDER' | 'TRIPMATE_SUMMARY'; alreadyIssued: boolean }
  | { ok: false; error: string }
> {
  const [booking] = await db.select().from(bookings).where(eq(bookings.id, bookingId)).limit(1);
  if (!booking) return { ok: false, error: 'Booking not found.' };

  const allowedStatuses = new Set(['CONFIRMED', 'TICKET_PENDING', 'TICKET_ISSUED']);
  if (!allowedStatuses.has(booking.status)) {
    return {
      ok: false,
      error: `Cannot issue ticket while booking status is ${booking.status}. Verified provider confirmation is required first.`,
    };
  }

  const [existing] = await db
    .select()
    .from(tickets)
    .where(eq(tickets.bookingId, bookingId))
    .orderBy(desc(tickets.issuedAt))
    .limit(1);

  if (existing && existing.status === 'ISSUED') {
    return {
      ok: true,
      ticketId: existing.id,
      ticketCode: existing.ticketCode,
      issuerType: existing.issuerType === 'OFFICIAL_PROVIDER' ? 'OFFICIAL_PROVIDER' : 'TRIPMATE_SUMMARY',
      alreadyIssued: true,
    };
  }

  const [pb] = await db
    .select()
    .from(providerBookings)
    .where(eq(providerBookings.bookingId, bookingId))
    .orderBy(desc(providerBookings.updatedAt))
    .limit(1);

  if (!pb || pb.providerStatus !== 'CONFIRMED') {
    return {
      ok: false,
      error: 'A verified upstream provider confirmation record is required before issuing a ticket or voucher.',
    };
  }

  const category = normalizeBookingCategory(booking.type);
  const documentKind = documentKindForCategory(category);
  const issuerType: 'OFFICIAL_PROVIDER' | 'TRIPMATE_SUMMARY' =
    pb.isOfficialConfirmation && category !== 'Train'
      ? 'OFFICIAL_PROVIDER'
      : pb.isOfficialConfirmation && pb.providerCode === 'rail_authorized_booking'
      ? 'OFFICIAL_PROVIDER'
      : 'TRIPMATE_SUMMARY';

  const ticketCode = generateTicketCode(category);
  const rawQrSig = computeShortQrSignature(ticketCode);
  const verificationTokenHash = hashVerificationToken(rawQrSig);

  const passengers = await db.select().from(bookingPassengers).where(eq(bookingPassengers.bookingId, bookingId));
  const guests = await db.select().from(bookingGuests).where(eq(bookingGuests.bookingId, bookingId));
  const snapshot: TicketVersionSnapshot = {
    seatsOrRooms: booking.seatsOrRooms || '',
    travelDateTime: booking.travelDateTime || booking.travelDate || '',
    pnr: pb.providerPnr ?? booking.providerRef ?? null,
    eticketNumber: pb.providerEticketNumber ?? null,
    bookingStatus: booking.status,
    passengerCount: passengers.length,
    guestCount: guests.length,
  };

  const [created] = await db
    .insert(tickets)
    .values({
      ticketCode,
      bookingId: booking.id,
      userId: booking.userId,
      providerBookingId: pb.id,
      documentKind,
      issuerType,
      pnr: pb.providerPnr ?? booking.providerRef ?? null,
      eticketNumber: pb.providerEticketNumber ?? null,
      verificationTokenHash,
      status: 'ISSUED',
      metadata: {
        category,
        providerCode: pb.providerCode,
        isOfficialConfirmation: pb.isOfficialConfirmation,
        versionNumber: 1,
        reissueReason: null,
        previousTicketId: null,
        previousTicketCode: null,
        supersededByTicketId: null,
        supersededByTicketCode: null,
        changeSummary: ['Initial ticket version issued'],
        reissuedAt: new Date().toISOString(),
        snapshot,
      },
    })
    .returning();

  await db
    .update(bookings)
    .set({
      status: 'TICKET_ISSUED',
      ticketStatus: 'TICKET_ISSUED',
      updatedAt: new Date(),
    })
    .where(eq(bookings.id, booking.id));

  const pdfData = await loadTicketRenderData(booking.id);
  if (pdfData) {
    const rendered = await renderTicketPdfBuffer(pdfData);
    await db.insert(bookingDocuments).values({
      bookingId: booking.id,
      ticketId: created.id,
      userId: booking.userId,
      docType: issuerType === 'OFFICIAL_PROVIDER' ? 'OFFICIAL_PROVIDER_PDF' : 'TICKET_PDF',
      issuerType,
      filename: rendered.filename,
      mimeType: 'application/pdf',
      storageKey: `on_demand:${created.ticketCode}`,
      sha256Hash: rendered.sha256Hash,
      sizeBytes: rendered.sizeBytes,
    });
  }

  return { ok: true, ticketId: created.id, ticketCode: created.ticketCode, issuerType, alreadyIssued: false };
}

export async function listTicketVersionHistory(bookingId: string): Promise<TicketVersionEntry[]> {
  const rows = await db
    .select()
    .from(tickets)
    .where(eq(tickets.bookingId, bookingId))
    .orderBy(desc(tickets.issuedAt));

  return rows
    .map((row, idx) => {
      const meta = (row.metadata ?? {}) as Record<string, unknown>;
      const rawVer = Number(meta['versionNumber']);
      const fallbackVer = rows.length - idx;
      const versionNumber = Number.isFinite(rawVer) && rawVer >= 1 ? Math.floor(rawVer) : fallbackVer;
      return {
        id: row.id,
        ticketCode: row.ticketCode,
        versionNumber,
        status: row.status,
        isCurrent: row.status === 'ISSUED',
        isSuperseded: row.status === 'SUPERSEDED',
        documentKind: row.documentKind,
        issuerType: row.issuerType,
        pnr: row.pnr ?? null,
        eticketNumber: row.eticketNumber ?? null,
        issuedAt: row.issuedAt.toISOString(),
        voidedAt: row.voidedAt ? row.voidedAt.toISOString() : null,
        reissueReason: typeof meta['reissueReason'] === 'string' ? meta['reissueReason'] : null,
        reissuedByEmail: typeof meta['reissuedByEmail'] === 'string' ? meta['reissuedByEmail'] : null,
        previousTicketCode: typeof meta['previousTicketCode'] === 'string' ? meta['previousTicketCode'] : null,
        supersededByTicketCode:
          typeof meta['supersededByTicketCode'] === 'string' ? meta['supersededByTicketCode'] : null,
        changeSummary: Array.isArray(meta['changeSummary'])
          ? meta['changeSummary'].map((s) => String(s)).slice(0, 12)
          : versionNumber === 1
          ? ['Initial ticket version issued']
          : ['Reissued version'],
        snapshot:
          meta['snapshot'] && typeof meta['snapshot'] === 'object'
            ? (meta['snapshot'] as TicketVersionSnapshot)
            : null,
      };
    })
    .sort((a, b) => b.versionNumber - a.versionNumber || b.issuedAt.localeCompare(a.issuedAt));
}

export async function reissueTicketForBooking(params: {
  bookingId: string;
  actorUserId: string;
  actorEmail: string;
  reason: string;
  idempotencyKey?: string | null;
  seatsOrRooms?: string;
  travelDateTime?: string;
}): Promise<
  | {
      ok: true;
      ticketId: string;
      ticketCode: string;
      versionNumber: number;
      previousTicketCode: string | null;
      changeSummary: string[];
      deduplicated: boolean;
    }
  | { ok: false; status: number; error: string }
> {
  const cleanReason = params.reason.trim().slice(0, 240);
  if (cleanReason.length < 3) {
    return { ok: false, status: 400, error: 'A reissue reason (minimum 3 characters) is required.' };
  }

  const [booking] = await db.select().from(bookings).where(eq(bookings.id, params.bookingId)).limit(1);
  if (!booking) return { ok: false, status: 404, error: 'Booking not found.' };

  const allowedStatuses = new Set(['CONFIRMED', 'TICKET_PENDING', 'TICKET_ISSUED']);
  if (!allowedStatuses.has(booking.status)) {
    return {
      ok: false,
      status: 409,
      error: `Cannot reissue ticket while booking status is ${booking.status}.`,
    };
  }

  const existingVersions = await db
    .select()
    .from(tickets)
    .where(eq(tickets.bookingId, params.bookingId))
    .orderBy(desc(tickets.issuedAt));

  const cleanIdemKey = params.idempotencyKey?.trim().slice(0, 120) || null;
  if (cleanIdemKey) {
    const duplicate = existingVersions.find((row) => {
      const m = (row.metadata ?? {}) as Record<string, unknown>;
      return m['idempotencyKey'] === cleanIdemKey;
    });
    if (duplicate) {
      const m = (duplicate.metadata ?? {}) as Record<string, unknown>;
      return {
        ok: true,
        ticketId: duplicate.id,
        ticketCode: duplicate.ticketCode,
        versionNumber: Number(m['versionNumber'] ?? 1),
        previousTicketCode: typeof m['previousTicketCode'] === 'string' ? m['previousTicketCode'] : null,
        changeSummary: Array.isArray(m['changeSummary']) ? m['changeSummary'].map(String) : [],
        deduplicated: true,
      };
    }
  }

  const currentIssued = existingVersions.find((t) => t.status === 'ISSUED') ?? existingVersions[0];
  const [pb] = await db
    .select()
    .from(providerBookings)
    .where(eq(providerBookings.bookingId, params.bookingId))
    .orderBy(desc(providerBookings.updatedAt))
    .limit(1);

  if (!currentIssued && (!pb || pb.providerStatus !== 'CONFIRMED')) {
    return {
      ok: false,
      status: 409,
      error: 'A verified confirmation or prior issued ticket is required before reissuing.',
    };
  }

  // Apply explicit operational updates (never fabricating PNRs or confirmations)
  const nextSeats = params.seatsOrRooms !== undefined ? params.seatsOrRooms.trim().slice(0, 120) : booking.seatsOrRooms;
  const nextDateTime =
    params.travelDateTime !== undefined && params.travelDateTime.trim().length > 0
      ? params.travelDateTime.trim().slice(0, 80)
      : booking.travelDateTime || booking.travelDate;

  const passengers = await db.select().from(bookingPassengers).where(eq(bookingPassengers.bookingId, params.bookingId));
  const guests = await db.select().from(bookingGuests).where(eq(bookingGuests.bookingId, params.bookingId));

  const nextSnapshot: TicketVersionSnapshot = {
    seatsOrRooms: nextSeats || '',
    travelDateTime: nextDateTime || '',
    pnr: pb?.providerPnr ?? currentIssued?.pnr ?? booking.providerRef ?? null,
    eticketNumber: pb?.providerEticketNumber ?? currentIssued?.eticketNumber ?? null,
    bookingStatus: 'TICKET_ISSUED',
    passengerCount: passengers.length,
    guestCount: guests.length,
  };

  const prevMeta = (currentIssued?.metadata ?? {}) as Record<string, unknown>;
  const prevVersion = existingVersions.reduce((max, row) => {
    const m = (row.metadata ?? {}) as Record<string, unknown>;
    const v = Number(m['versionNumber']);
    return Number.isFinite(v) && v > max ? v : max;
  }, existingVersions.length);
  const nextVersionNumber = prevVersion + 1;

  const prevSnapshot = currentIssued
    ? ((prevMeta['snapshot'] as Partial<TicketVersionSnapshot> | undefined) ?? {
        seatsOrRooms: booking.seatsOrRooms || '',
        travelDateTime: booking.travelDateTime || booking.travelDate || '',
        pnr: currentIssued.pnr ?? booking.providerRef ?? null,
        eticketNumber: currentIssued.eticketNumber ?? null,
        bookingStatus: booking.status,
        passengerCount: passengers.length,
        guestCount: guests.length,
      })
    : null;

  const changeSummary = computeTicketVersionDiff(prevSnapshot, nextSnapshot);
  const category = normalizeBookingCategory(booking.type);
  const documentKind = documentKindForCategory(category);
  const issuerType: 'OFFICIAL_PROVIDER' | 'TRIPMATE_SUMMARY' =
    currentIssued?.issuerType === 'OFFICIAL_PROVIDER'
      ? 'OFFICIAL_PROVIDER'
      : pb?.isOfficialConfirmation && (category !== 'Train' || pb.providerCode === 'rail_authorized_booking')
      ? 'OFFICIAL_PROVIDER'
      : 'TRIPMATE_SUMMARY';

  const newTicketCode = generateTicketCode(category);
  const rawQrSig = computeShortQrSignature(newTicketCode);
  const verificationTokenHash = hashVerificationToken(rawQrSig);
  const now = new Date();

  const created = await db.transaction(async (tx) => {
    if (nextSeats !== booking.seatsOrRooms || nextDateTime !== (booking.travelDateTime || booking.travelDate)) {
      await tx
        .update(bookings)
        .set({
          seatsOrRooms: nextSeats,
          travelDateTime: nextDateTime,
          status: 'TICKET_ISSUED',
          ticketStatus: 'TICKET_ISSUED',
          updatedAt: now,
        })
        .where(eq(bookings.id, booking.id));
    } else {
      await tx
        .update(bookings)
        .set({ status: 'TICKET_ISSUED', ticketStatus: 'TICKET_ISSUED', updatedAt: now })
        .where(eq(bookings.id, booking.id));
    }

    const [inserted] = await tx
      .insert(tickets)
      .values({
        ticketCode: newTicketCode,
        bookingId: booking.id,
        userId: booking.userId,
        providerBookingId: pb?.id ?? currentIssued?.providerBookingId ?? null,
        documentKind,
        issuerType,
        pnr: nextSnapshot.pnr,
        eticketNumber: nextSnapshot.eticketNumber,
        verificationTokenHash,
        status: 'ISSUED',
        issuedAt: now,
        metadata: {
          category,
          providerCode: pb?.providerCode ?? prevMeta['providerCode'] ?? null,
          isOfficialConfirmation: pb?.isOfficialConfirmation ?? prevMeta['isOfficialConfirmation'] ?? false,
          versionNumber: nextVersionNumber,
          reissueReason: cleanReason,
          previousTicketId: currentIssued?.id ?? null,
          previousTicketCode: currentIssued?.ticketCode ?? null,
          supersededByTicketId: null,
          supersededByTicketCode: null,
          reissuedByUserId: params.actorUserId,
          reissuedByEmail: params.actorEmail,
          reissuedAt: now.toISOString(),
          idempotencyKey: cleanIdemKey,
          changeSummary,
          snapshot: nextSnapshot,
        },
      })
      .returning();

    // Mark prior ISSUED ticket(s) as SUPERSEDED so old PDFs/QR codes can never pass as active
    for (const old of existingVersions) {
      if (old.status !== 'ISSUED') continue;
      const oldMeta = (old.metadata ?? {}) as Record<string, unknown>;
      await tx
        .update(tickets)
        .set({
          status: 'SUPERSEDED',
          voidedAt: now,
          metadata: {
            ...oldMeta,
            supersededByTicketId: inserted.id,
            supersededByTicketCode: inserted.ticketCode,
            supersededAt: now.toISOString(),
          },
        })
        .where(and(eq(tickets.id, old.id), eq(tickets.bookingId, booking.id)));
    }

    await tx.insert(auditLogs).values({
      actorUserId: params.actorUserId,
      actorEmail: params.actorEmail,
      action: 'TICKET_REISSUED',
      module: 'TicketVersioning',
      entityType: 'ticket',
      entityId: inserted.id,
      details: JSON.stringify({
        bookingReference: booking.reference,
        versionNumber: nextVersionNumber,
        previousTicketCode: currentIssued?.ticketCode ?? null,
        newTicketCode: inserted.ticketCode,
        reason: cleanReason,
        changeSummary,
      }),
    });

    return inserted;
  });

  // Render & catalog SHA-256 hash of newly issued version
  const pdfData = await loadTicketRenderData(booking.id, 'auto', created.ticketCode);
  if (pdfData) {
    const rendered = await renderTicketPdfBuffer(pdfData);
    await db.insert(bookingDocuments).values({
      bookingId: booking.id,
      ticketId: created.id,
      userId: booking.userId,
      docType: issuerType === 'OFFICIAL_PROVIDER' ? 'OFFICIAL_PROVIDER_PDF' : 'TICKET_PDF',
      issuerType,
      filename: rendered.filename,
      mimeType: 'application/pdf',
      storageKey: `on_demand:${created.ticketCode}`,
      sha256Hash: rendered.sha256Hash,
      sizeBytes: rendered.sizeBytes,
    });
  }

  await db.insert(notifications).values({
    userId: booking.userId,
    title: `Ticket Reissued (v${nextVersionNumber}) — ${booking.reference}`,
    message: `New active ticket ${created.ticketCode} issued. Reason: ${cleanReason}.${
      currentIssued ? ` Previous ticket ${currentIssued.ticketCode} is now SUPERSEDED — do not use it for boarding.` : ''
    }`,
    type: 'booking',
  });

  return {
    ok: true,
    ticketId: created.id,
    ticketCode: created.ticketCode,
    versionNumber: nextVersionNumber,
    previousTicketCode: currentIssued?.ticketCode ?? null,
    changeSummary,
    deduplicated: false,
  };
}

export async function loadTicketRenderData(
  bookingId: string,
  theme: TicketDesignTheme = 'auto',
  requestedTicketCode?: string
): Promise<TicketRenderData | null> {
  const [booking] = await db.select().from(bookings).where(eq(bookings.id, bookingId)).limit(1);
  if (!booking) return null;

  const allTickets = await db
    .select()
    .from(tickets)
    .where(eq(tickets.bookingId, bookingId))
    .orderBy(desc(tickets.issuedAt));

  if (allTickets.length === 0) return null;

  const ticket = requestedTicketCode
    ? allTickets.find((t) => t.ticketCode.toUpperCase() === requestedTicketCode.trim().toUpperCase())
    : allTickets.find((t) => t.status === 'ISSUED') ?? allTickets[0];

  if (!ticket) return null;

  const ticketMeta = (ticket.metadata ?? {}) as Record<string, unknown>;
  const snap = (ticketMeta['snapshot'] ?? null) as Partial<TicketVersionSnapshot> | null;
  const verIdx = allTickets.findIndex((t) => t.id === ticket.id);
  const rawVer = Number(ticketMeta['versionNumber']);
  const versionNumber = Number.isFinite(rawVer) && rawVer >= 1 ? Math.floor(rawVer) : allTickets.length - verIdx;

  const [pb] = await db
    .select()
    .from(providerBookings)
    .where(eq(providerBookings.bookingId, bookingId))
    .orderBy(desc(providerBookings.updatedAt))
    .limit(1);

  const passengers = await db.select().from(bookingPassengers).where(eq(bookingPassengers.bookingId, bookingId));
  const guests = await db.select().from(bookingGuests).where(eq(bookingGuests.bookingId, bookingId));
  const category = normalizeBookingCategory(booking.type);

  return {
    ticketCode: ticket.ticketCode,
    bookingReference: booking.reference,
    category,
    documentKind: (ticket.documentKind as TicketDocumentKind) || documentKindForCategory(category),
    issuerType: ticket.issuerType === 'OFFICIAL_PROVIDER' ? 'OFFICIAL_PROVIDER' : 'TRIPMATE_SUMMARY',
    isDemo: Boolean(booking.isDemo),
    title: booking.title,
    subtitle: booking.subtitle,
    travelDate: booking.travelDate,
    travelDateTime: snap?.travelDateTime || booking.travelDateTime || booking.travelDate,
    customerName: booking.customerName,
    providerName: booking.provider,
    pnr: snap?.pnr ?? ticket.pnr ?? pb?.providerPnr ?? booking.providerRef ?? null,
    eticketNumber: snap?.eticketNumber ?? ticket.eticketNumber ?? pb?.providerEticketNumber ?? null,
    providerOrderRef: pb?.providerOrderRef ?? null,
    bookingStatus: ticket.status === 'SUPERSEDED' ? 'SUPERSEDED' : booking.status,
    paymentStatus: booking.paymentStatus,
    seatsOrRooms: snap?.seatsOrRooms ?? booking.seatsOrRooms,
    cancellationPolicy: booking.cancellationPolicy,
    details: (booking.details ?? {}) as Record<string, string>,
    fare: {
      baseAmountInr: Number(booking.baseAmountInr || booking.totalAmountInr),
      taxAmountInr: Number(booking.taxAmountInr || 0),
      serviceFeeInr: Number(booking.serviceFeeInr || 0),
      providerFeeInr: Number(booking.providerFeeInr || 0),
      discountAmountInr: Number(booking.discountAmountInr || 0),
      totalAmountInr: Number(booking.totalAmountInr),
      currency: booking.currency || 'INR',
    },
    passengers: passengers.map((p) => ({
      fullName: p.fullName,
      passengerType: p.passengerType,
      age: p.age,
      gender: p.gender,
      assignedSeatOrBerth: p.assignedSeatOrBerth,
      seatPreference: p.seatPreference,
      mealPreference: p.mealPreference,
      baggageSelection: p.baggageSelection,
      idDocType: p.idDocType,
      idDocLast4: p.idDocLast4,
    })),
    guests: guests.map((g) => ({
      fullName: g.fullName,
      roomNumberLabel: g.roomNumberLabel,
      roomCategory: g.roomCategory,
      guestType: g.guestType,
      isPrimaryGuest: g.isPrimaryGuest,
      specialRequests: g.specialRequests,
    })),
    issuedAt: ticket.issuedAt.toISOString(),
    verificationUrl: buildQrVerificationPayload(ticket.ticketCode),
    theme,
    versionNumber,
    ticketStatus: ticket.status,
    reissueReason: typeof ticketMeta['reissueReason'] === 'string' ? ticketMeta['reissueReason'] : null,
    supersededByTicketCode:
      typeof ticketMeta['supersededByTicketCode'] === 'string' ? ticketMeta['supersededByTicketCode'] : null,
    voidedAt: ticket.voidedAt ? ticket.voidedAt.toISOString() : null,
  };
}

export async function generateReceiptPdfForBooking(
  bookingId: string,
  docVariant: 'receipt' | 'tax_invoice' = 'receipt'
) {
  const [booking] = await db.select().from(bookings).where(eq(bookings.id, bookingId)).limit(1);
  if (!booking) return null;

  const [payment] = await db
    .select()
    .from(payments)
    .where(eq(payments.bookingId, bookingId))
    .orderBy(desc(payments.createdAt))
    .limit(1);

  const [invoice] = await db
    .select()
    .from(invoices)
    .where(eq(invoices.bookingId, bookingId))
    .orderBy(desc(invoices.issuedAt))
    .limit(1);

  if (!payment && !invoice) return null;

  const configuredGstin = process.env['BUSINESS_GSTIN']?.trim() || null;

  return renderInvoicePdfBuffer({
    invoiceNumber: invoice?.invoiceNumber ?? `SUMMARY-${booking.reference}`,
    bookingReference: booking.reference,
    paymentReference: payment?.paymentReference ?? 'N/A',
    razorpayPaymentId: payment?.providerPaymentId ?? null,
    customerName: booking.customerName,
    title: booking.title,
    category: booking.type,
    paymentMethod: payment?.method ?? 'Razorpay',
    status: payment?.status ?? invoice?.status ?? booking.paymentStatus,
    baseAmountInr: Number(booking.baseAmountInr || booking.totalAmountInr),
    taxAmountInr: Number(booking.taxAmountInr || 0),
    serviceFeeInr: Number(booking.serviceFeeInr || 0),
    providerFeeInr: Number(booking.providerFeeInr || 0),
    discountAmountInr: Number(booking.discountAmountInr || 0),
    totalAmountInr: Number(booking.totalAmountInr),
    refundedAmountInr: Number(payment?.refundedAmountInr ?? 0),
    currency: booking.currency || 'INR',
    issuedAt: (invoice?.issuedAt ?? payment?.createdAt ?? booking.createdAt).toISOString(),
    docVariant,
    gstin: configuredGstin,
  });
}
