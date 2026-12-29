import { authFetch } from '../lib/firebase';

export type TicketTheme = 'auto' | 'yatrasaathi' | 'airline' | 'rail' | 'hotel' | 'minimal';

export interface WalletBookingItem {
  id: string;
  tripId: string | null;
  reference: string;
  type: string;
  title: string;
  subtitle: string;
  provider: string;
  travelDate: string;
  travelDateTime: string;
  seatsOrRooms: string;
  status: string;
  paymentStatus: string;
  ticketStatus: string;
  isDemo: boolean;
  totalAmountInr: number;
  currency: string;
  hasTicket: boolean;
  ticketCode: string | null;
  documentKind: string | null;
  issuerType: string | null;
  pnr: string | null;
  hasReceipt: boolean;
  invoiceNumber: string | null;
  documentCount: number;
  updatedAt: string;
  details: Record<string, string>;
  cancellationPolicy: string;
}

export interface WalletTravelDoc {
  id: string;
  tripId: string | null;
  title: string;
  category: string;
  tripName: string;
  issueDate: string;
  fileSize: string;
  reference: string;
  storageAttached: boolean;
}

export interface WalletShareRecord {
  jti: string;
  label: string;
  scope: string;
  targetCount: number;
  expiresAt: string;
  revoked: boolean;
  expired: boolean;
  active: boolean;
  createdAt: string;
}

export interface WalletSnapshot {
  items: WalletBookingItem[];
  travelDocuments: WalletTravelDoc[];
  trips: Array<{
    id: string;
    title: string;
    destinationName: string;
    departureDate: string;
    returnDate: string;
    status: string;
  }>;
  refunds: Array<{
    id: string;
    bookingId: string;
    refundReference: string;
    amountInr: number;
    status: string;
    refundType: string;
    createdAt: string;
  }>;
  shares: WalletShareRecord[];
  integrations: {
    emailConfigured: boolean;
    storageMode: 'ACTIVE' | 'BUCKET_NOT_ACTIVE' | 'NOT_CONFIGURED';
    gstinConfigured: boolean;
  };
}

export interface CalendarEventLink {
  uid: string;
  eventKind: string;
  title: string;
  location: string;
  startsAt: string;
  endsAt: string;
  reminderMinutesBefore: number;
  googleCalendarUrl: string;
}

export interface NotificationPrefs {
  timezone: string;
  inAppEnabled: boolean;
  emailEnabled: boolean;
  bookingAlerts: boolean;
  weatherAlerts: boolean;
  priceAlerts: boolean;
}

export interface TicketVersionRecord {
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
  snapshot: {
    seatsOrRooms: string;
    travelDateTime: string;
    pnr: string | null;
    eticketNumber: string | null;
    bookingStatus: string;
    passengerCount: number;
    guestCount: number;
  } | null;
}

async function readJson<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const walletClient = {
  async getWallet(): Promise<WalletSnapshot> {
    const res = await authFetch('/api/wallet');
    return readJson<WalletSnapshot>(res);
  },

  async fetchBookingDocumentPdf(
    bookingId: string,
    opts: { kind: 'ticket' | 'receipt' | 'tax_invoice'; theme?: TicketTheme; ticketCode?: string }
  ): Promise<{ blob: Blob; filename: string }> {
    const params = new URLSearchParams({ kind: opts.kind });
    if (opts.theme) params.set('theme', opts.theme);
    if (opts.ticketCode) params.set('ticketCode', opts.ticketCode);
    const res = await authFetch(`/api/bookings/${encodeURIComponent(bookingId)}/document/pdf?${params.toString()}`);
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error((errData as { error?: string }).error || `Unable to download PDF (${res.status})`);
    }
    const cd = res.headers.get('Content-Disposition') || '';
    const match = cd.match(/filename="([^"]+)"/i);
    const filename = match?.[1] || `YatraSaathi-${opts.kind}-${bookingId.slice(0, 8)}.pdf`;
    const blob = await res.blob();
    return { blob, filename };
  },

  async generateDocument(bookingId: string) {
    const res = await authFetch(`/api/bookings/${encodeURIComponent(bookingId)}/generate-document`, {
      method: 'POST',
    });
    return readJson<{ ok: boolean; ticketCode: string; alreadyIssued: boolean }>(res);
  },

  async getTicketVersions(bookingId: string) {
    const res = await authFetch(`/api/bookings/${encodeURIComponent(bookingId)}/ticket-versions`);
    return readJson<{
      bookingId: string;
      bookingReference: string;
      bookingStatus: string;
      activeVersion: TicketVersionRecord | null;
      totalVersions: number;
      versions: TicketVersionRecord[];
    }>(res);
  },

  async reissueTicket(
    bookingId: string,
    input: { reason: string; seatsOrRooms?: string; travelDateTime?: string; idempotencyKey?: string }
  ) {
    const res = await authFetch(`/api/bookings/${encodeURIComponent(bookingId)}/tickets/reissue`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
    return readJson<{
      ok: true;
      ticketId: string;
      ticketCode: string;
      versionNumber: number;
      previousTicketCode: string | null;
      changeSummary: string[];
      deduplicated: boolean;
    }>(res);
  },

  async resendConfirmation(bookingId: string) {
    const res = await authFetch(`/api/bookings/${encodeURIComponent(bookingId)}/resend-confirmation`, {
      method: 'POST',
    });
    return readJson<{
      ok: boolean;
      inAppNotificationSent: boolean;
      emailSent: boolean;
      emailStatus: string;
      message: string;
    }>(res);
  },

  async getCalendarLinks(bookingId: string) {
    const res = await authFetch(`/api/bookings/${encodeURIComponent(bookingId)}/calendar-links`);
    return readJson<{ icsDownloadUrl: string; events: CalendarEventLink[] }>(res);
  },

  async downloadBookingIcs(bookingId: string, reference: string) {
    const res = await authFetch(`/api/bookings/${encodeURIComponent(bookingId)}/calendar.ics`);
    if (!res.ok) throw new Error('Unable to generate calendar file.');
    const blob = await res.blob();
    triggerBlobDownload(blob, `YatraSaathi-${reference}.ics`);
  },

  async createShare(input: {
    scope: 'booking' | 'ticket' | 'trip' | 'bundle';
    targetIds: string[];
    label: string;
    ttlHours?: number;
  }) {
    const res = await authFetch('/api/shares', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    return readJson<{ jti: string; shareUrl: string; expiresAt: string; viewOnly: true }>(res);
  },

  async revokeShare(jti: string) {
    const res = await authFetch(`/api/shares/${encodeURIComponent(jti)}/revoke`, {
      method: 'POST',
    });
    return readJson<{ ok: boolean; revoked: boolean }>(res);
  },

  async resolveSharedPublic(token: string) {
    const res = await fetch(`/api/shared/${encodeURIComponent(token)}`);
    return readJson<{
      ok: true;
      meta: { label: string; scope: string; expiresAt: string; viewOnly: true };
      items: Array<Record<string, unknown>>;
    }>(res);
  },

  async getNotificationPrefs() {
    const res = await authFetch('/api/notifications/preferences');
    return readJson<{
      preferences: NotificationPrefs;
      emailProviderConfigured: boolean;
      pushProviderConfigured: boolean;
      smsProviderConfigured: boolean;
    }>(res);
  },

  async updateNotificationPrefs(patch: Partial<NotificationPrefs>) {
    const res = await authFetch('/api/notifications/preferences', {
      method: 'PUT',
      body: JSON.stringify(patch),
    });
    return readJson<{ preferences: NotificationPrefs }>(res);
  },

  async generateReminders() {
    const res = await authFetch('/api/notifications/generate-reminders', { method: 'POST' });
    return readJson<{ ok: boolean; remindersCreated: number }>(res);
  },
};

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener noreferrer';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
