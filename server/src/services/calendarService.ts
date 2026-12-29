import { normalizeBookingCategory } from '../utils/bookingState.ts';

export interface CalendarEventSpec {
  uid: string;
  eventKind: string;
  title: string;
  description: string;
  location: string;
  startsAt: Date;
  endsAt: Date;
  reminderMinutesBefore: number;
  googleCalendarUrl: string;
}

function escapeIcsText(value: string): string {
  return String(value ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

function toIcsUtcStamp(date: Date): string {
  const iso = date.toISOString(); // YYYY-MM-DDTHH:mm:ss.sssZ
  return iso.replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

function parseBestDate(primary?: string | null, fallback?: string | null): Date {
  const candidates = [primary, fallback].filter(Boolean) as string[];
  for (const raw of candidates) {
    const parsed = new Date(raw);
    if (!Number.isNaN(parsed.getTime())) return parsed;
    const dateOnly = raw.match(/(\d{4}-\d{2}-\d{2})/);
    if (dateOnly) {
      const d = new Date(`${dateOnly[1]}T09:00:00+05:30`);
      if (!Number.isNaN(d.getTime())) return d;
    }
  }
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
  tomorrow.setMinutes(0, 0, 0);
  return tomorrow;
}

export function buildGoogleCalendarUrl(spec: {
  title: string;
  description: string;
  location: string;
  startsAt: Date;
  endsAt: Date;
}): string {
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: spec.title.slice(0, 140),
    dates: `${toIcsUtcStamp(spec.startsAt)}/${toIcsUtcStamp(spec.endsAt)}`,
    details: spec.description.slice(0, 800),
    location: spec.location.slice(0, 180),
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export function buildCalendarEventsForBooking(booking: {
  reference: string;
  type: string;
  title: string;
  subtitle?: string;
  provider?: string;
  travelDate?: string | null;
  travelDateTime?: string | null;
  seatsOrRooms?: string;
  status: string;
  isDemo?: boolean;
  details?: Record<string, string> | null;
}): CalendarEventSpec[] {
  const category = normalizeBookingCategory(booking.type);
  const details = booking.details ?? {};
  const demoPrefix = booking.isDemo ? '[DEMO] ' : '';
  const safeRef = booking.reference.replace(/[^A-Za-z0-9_-]/g, '');
  const baseDesc = [
    `Reference: ${booking.reference}`,
    booking.provider ? `Provider: ${booking.provider}` : '',
    `Status: ${booking.status}`,
    booking.seatsOrRooms ? `Seats/Rooms: ${booking.seatsOrRooms}` : '',
    booking.isDemo ? 'Note: Demo / Sandbox booking — not a live reservation.' : '',
  ]
    .filter(Boolean)
    .join('\n');

  if (category === 'Hotel' || category === 'Resort' || category === 'Homestay') {
    const checkInStart = parseBestDate(details['check_in'] || details['checkIn'], booking.travelDate);
    if (checkInStart.getUTCHours() === 0) checkInStart.setUTCHours(8, 30, 0, 0); // ~14:00 IST
    const checkInEnd = new Date(checkInStart.getTime() + 60 * 60 * 1000);

    const checkOutStart = details['check_out'] || details['checkOut']
      ? parseBestDate(details['check_out'] || details['checkOut'], booking.travelDate)
      : new Date(checkInStart.getTime() + 24 * 60 * 60 * 1000);
    if (checkOutStart <= checkInStart) checkOutStart.setTime(checkInStart.getTime() + 21 * 60 * 60 * 1000);
    const checkOutEnd = new Date(checkOutStart.getTime() + 60 * 60 * 1000);

    const location = details['address'] || details['location'] || booking.subtitle || booking.title;
    const checkInTitle = `${demoPrefix}${category} Check-in: ${booking.title}`;
    const checkOutTitle = `${demoPrefix}${category} Check-out: ${booking.title}`;

    return [
      {
        uid: `yatrasaathi-${safeRef}-checkin@yatrasaathi.ai`,
        eventKind: 'HOTEL_CHECKIN',
        title: checkInTitle,
        description: baseDesc,
        location,
        startsAt: checkInStart,
        endsAt: checkInEnd,
        reminderMinutesBefore: 1440,
        googleCalendarUrl: buildGoogleCalendarUrl({
          title: checkInTitle,
          description: baseDesc,
          location,
          startsAt: checkInStart,
          endsAt: checkInEnd,
        }),
      },
      {
        uid: `yatrasaathi-${safeRef}-checkout@yatrasaathi.ai`,
        eventKind: 'HOTEL_CHECKOUT',
        title: checkOutTitle,
        description: baseDesc,
        location,
        startsAt: checkOutStart,
        endsAt: checkOutEnd,
        reminderMinutesBefore: 120,
        googleCalendarUrl: buildGoogleCalendarUrl({
          title: checkOutTitle,
          description: baseDesc,
          location,
          startsAt: checkOutStart,
          endsAt: checkOutEnd,
        }),
      },
    ];
  }

  const start = parseBestDate(booking.travelDateTime, booking.travelDate);
  const durationHours = category === 'Flight' ? 2.5 : category === 'Cruise' ? 6 : category === 'Tour Package' ? 4 : 2;
  const end = new Date(start.getTime() + durationHours * 60 * 60 * 1000);
  const location =
    details['origin_airport'] ||
    details['boarding_point'] ||
    details['boarding_station'] ||
    details['pickup_location'] ||
    booking.subtitle ||
    '';

  const eventKind =
    category === 'Flight'
      ? 'FLIGHT_DEP'
      : category === 'Train'
      ? 'TRAIN_DEP'
      : category === 'Bus'
      ? 'BUS_DEP'
      : category === 'Ferry' || category === 'Cruise'
      ? 'FERRY_DEP'
      : 'ACTIVITY';

  const title = `${demoPrefix}${category}: ${booking.title}`;
  return [
    {
      uid: `yatrasaathi-${safeRef}-${eventKind.toLowerCase()}@yatrasaathi.ai`,
      eventKind,
      title,
      description: baseDesc,
      location,
      startsAt: start,
      endsAt: end,
      reminderMinutesBefore: category === 'Flight' ? 180 : 120,
      googleCalendarUrl: buildGoogleCalendarUrl({
        title,
        description: baseDesc,
        location,
        startsAt: start,
        endsAt: end,
      }),
    },
  ];
}

export function serializeIcsCalendar(events: CalendarEventSpec[], calendarName = 'YatraSaathi AI Travel'): string {
  const dtStamp = toIcsUtcStamp(new Date());
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//YatraSaathi AI//Travel Wallet//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(calendarName)}`,
  ];

  for (const ev of events) {
    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${ev.uid}`);
    lines.push(`DTSTAMP:${dtStamp}`);
    lines.push(`DTSTART:${toIcsUtcStamp(ev.startsAt)}`);
    lines.push(`DTEND:${toIcsUtcStamp(ev.endsAt)}`);
    lines.push(`SUMMARY:${escapeIcsText(ev.title)}`);
    lines.push(`DESCRIPTION:${escapeIcsText(ev.description)}`);
    if (ev.location) lines.push(`LOCATION:${escapeIcsText(ev.location)}`);
    lines.push('STATUS:CONFIRMED');
    lines.push('BEGIN:VALARM');
    lines.push(`TRIGGER:-PT${Math.max(15, ev.reminderMinutesBefore)}M`);
    lines.push('ACTION:DISPLAY');
    lines.push(`DESCRIPTION:${escapeIcsText(ev.title)}`);
    lines.push('END:VALARM');
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return `${lines.join('\r\n')}\r\n`;
}
