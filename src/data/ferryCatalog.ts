export interface FerryTerminalRecord {
  code: string;
  name: string;
  city: string;
  stateCode: string;
  regionName: string;
  lat: number;
  lng: number;
  isInternational: boolean;
  sourceUrl: string;
}

export interface VerifiedFerryRouteRecord {
  routeSlug: string;
  departureTerminalCode: string;
  arrivalTerminalCode: string;
  departurePortName: string;
  arrivalPortName: string;
  regionName: string;
  stateCode: string;
  knownOperators: string[];
  passengerCategories: string[];
  approxCrossingMinutes: number | null;
  seasonalNotes: string;
  bookingConditions: string;
  liveBookingStatus: 'PROVIDER_NOT_CONFIGURED';
  officialInfoUrl: string;
  sourceStatus: 'VERIFIED_REFERENCE_DATA';
}

export const VERIFIED_FERRY_TERMINALS: FerryTerminalRecord[] = [
  // Andaman & Nicobar Islands
  { code: 'AN-PB-HADDO', name: 'Haddo Wharf / Sri Vijaya Puram Jetty', city: 'Sri Vijaya Puram (Port Blair)', stateCode: 'AN', regionName: 'Andaman and Nicobar Islands', lat: 11.6852, lng: 92.7192, isInternational: false, sourceUrl: 'https://www.andamantourism.gov.in/' },
  { code: 'AN-HVL-JETTY', name: 'Swaraj Dweep (Havelock) Jetty', city: 'Swaraj Dweep (Havelock Island)', stateCode: 'AN', regionName: 'Andaman and Nicobar Islands', lat: 12.0369, lng: 92.9873, isInternational: false, sourceUrl: 'https://www.andamantourism.gov.in/' },
  { code: 'AN-NL-JETTY', name: 'Shaheed Dweep (Neil Island) Jetty', city: 'Shaheed Dweep (Neil Island)', stateCode: 'AN', regionName: 'Andaman and Nicobar Islands', lat: 11.8331, lng: 93.0472, isInternational: false, sourceUrl: 'https://www.andamantourism.gov.in/' },

  // Lakshadweep
  { code: 'LD-KVT-JETTY', name: 'Kavaratti Island Jetty', city: 'Kavaratti', stateCode: 'LD', regionName: 'Lakshadweep', lat: 10.5626, lng: 72.6369, isInternational: false, sourceUrl: 'https://www.lakshadweeptourism.com/' },
  { code: 'LD-AGX-JETTY', name: 'Agatti Island Jetty', city: 'Agatti', stateCode: 'LD', regionName: 'Lakshadweep', lat: 10.8240, lng: 72.1822, isInternational: false, sourceUrl: 'https://www.lakshadweeptourism.com/' },

  // Kerala
  { code: 'KL-COK-WHARF', name: 'Ernakulam Boat Jetty & Willingdon Island Wharf', city: 'Kochi', stateCode: 'KL', regionName: 'Kerala', lat: 9.9708, lng: 76.2784, isInternational: false, sourceUrl: 'https://www.keralatourism.org/' },
  { code: 'KL-FKO-JETTY', name: 'Fort Kochi Ferry Terminal', city: 'Fort Kochi', stateCode: 'KL', regionName: 'Kerala', lat: 9.9679, lng: 76.2454, isInternational: false, sourceUrl: 'https://www.keralatourism.org/' },
  { code: 'KL-ALP-JETTY', name: 'Alappuzha SWTD Boat Jetty', city: 'Alappuzha', stateCode: 'KL', regionName: 'Kerala', lat: 9.4981, lng: 76.3388, isInternational: false, sourceUrl: 'https://www.keralatourism.org/' },

  // Goa
  { code: 'GA-PNJ-JETTY', name: 'Panaji Ferry Wharf', city: 'Panaji', stateCode: 'GA', regionName: 'Goa', lat: 15.5020, lng: 73.8336, isInternational: false, sourceUrl: 'https://goatourism.gov.in/' },
  { code: 'GA-DVR-JETTY', name: 'Old Goa – Divar Island Ferry Point', city: 'Divar Island', stateCode: 'GA', regionName: 'Goa', lat: 15.5123, lng: 73.9096, isInternational: false, sourceUrl: 'https://goatourism.gov.in/' },

  // Coastal Maharashtra
  { code: 'MH-BOM-GW', name: 'Gateway of India Ferry Wharf', city: 'Mumbai', stateCode: 'MH', regionName: 'Maharashtra', lat: 18.9220, lng: 72.8347, isInternational: false, sourceUrl: 'https://www.maharashtratourism.gov.in/' },
  { code: 'MH-MND-JETTY', name: 'Mandwa Jetty (Alibaug)', city: 'Mandwa', stateCode: 'MH', regionName: 'Maharashtra', lat: 18.8035, lng: 72.8746, isInternational: false, sourceUrl: 'https://www.maharashtratourism.gov.in/' },
  { code: 'MH-ELP-JETTY', name: 'Elephanta Island Jetty', city: 'Elephanta Island', stateCode: 'MH', regionName: 'Maharashtra', lat: 18.9633, lng: 72.9315, isInternational: false, sourceUrl: 'https://www.maharashtratourism.gov.in/' },

  // Assam River Ferry
  { code: 'AS-NMT-GHAT', name: 'Nimati Ghat Ferry Terminal', city: 'Jorhat', stateCode: 'AS', regionName: 'Assam', lat: 26.8548, lng: 94.2485, isInternational: false, sourceUrl: 'https://tourism.assam.gov.in/' },
  { code: 'AS-KML-GHAT', name: 'Kamalabari Ghat (Majuli)', city: 'Majuli', stateCode: 'AS', regionName: 'Assam', lat: 26.9125, lng: 94.1670, isInternational: false, sourceUrl: 'https://tourism.assam.gov.in/' },
];

/**
 * Verified reference ferry corridors across Indian islands and coasts.
 * IMPORTANT: No live schedules, seat counts, or fares are fabricated here.
 * Booking always requires an authorized ferry operator API or official portal.
 */
export const VERIFIED_FERRY_ROUTES: VerifiedFerryRouteRecord[] = [
  {
    routeSlug: 'an-portblair-swarajdweep',
    departureTerminalCode: 'AN-PB-HADDO',
    arrivalTerminalCode: 'AN-HVL-JETTY',
    departurePortName: 'Sri Vijaya Puram (Port Blair)',
    arrivalPortName: 'Swaraj Dweep (Havelock Island)',
    regionName: 'Andaman and Nicobar Islands',
    stateCode: 'AN',
    knownOperators: ['Directorate of Shipping Services (Govt.)', 'Authorized Private Catamaran Operators'],
    passengerCategories: ['Adult', 'Child', 'Infant', 'Island Resident'],
    approxCrossingMinutes: null,
    seasonalNotes: 'Weather-dependent operations; monsoon sea conditions may alter or cancel sailings.',
    bookingConditions: 'Valid government photo ID required. Carry confirmed operator ticket and check port reporting cutoff.',
    liveBookingStatus: 'PROVIDER_NOT_CONFIGURED',
    officialInfoUrl: 'https://www.andamantourism.gov.in/',
    sourceStatus: 'VERIFIED_REFERENCE_DATA',
  },
  {
    routeSlug: 'an-swarajdweep-shaheeddweep',
    departureTerminalCode: 'AN-HVL-JETTY',
    arrivalTerminalCode: 'AN-NL-JETTY',
    departurePortName: 'Swaraj Dweep (Havelock Island)',
    arrivalPortName: 'Shaheed Dweep (Neil Island)',
    regionName: 'Andaman and Nicobar Islands',
    stateCode: 'AN',
    knownOperators: ['Directorate of Shipping Services (Govt.)', 'Authorized Private Catamaran Operators'],
    passengerCategories: ['Adult', 'Child', 'Infant'],
    approxCrossingMinutes: null,
    seasonalNotes: 'Confirm sea advisories before planning same-day flight connections.',
    bookingConditions: 'Live seat inventory requires authorized operator integration.',
    liveBookingStatus: 'PROVIDER_NOT_CONFIGURED',
    officialInfoUrl: 'https://www.andamantourism.gov.in/',
    sourceStatus: 'VERIFIED_REFERENCE_DATA',
  },
  {
    routeSlug: 'ld-kochi-kavaratti',
    departureTerminalCode: 'KL-COK-WHARF',
    arrivalTerminalCode: 'LD-KVT-JETTY',
    departurePortName: 'Kochi (Willingdon Island Wharf)',
    arrivalPortName: 'Kavaratti Island (Lakshadweep)',
    regionName: 'Lakshadweep',
    stateCode: 'LD',
    knownOperators: ['Lakshadweep Administration Passenger Vessels (SPORTS)'],
    passengerCategories: ['Adult', 'Child', 'Permit Holder'],
    approxCrossingMinutes: null,
    seasonalNotes: 'Entry permit from Lakshadweep Administration is mandatory prior to travel. Seasonal sailing schedules vary.',
    bookingConditions: 'Live berth availability and schedules are NOT connected. Apply via official Lakshadweep Tourism portal.',
    liveBookingStatus: 'PROVIDER_NOT_CONFIGURED',
    officialInfoUrl: 'https://www.lakshadweeptourism.com/',
    sourceStatus: 'VERIFIED_REFERENCE_DATA',
  },
  {
    routeSlug: 'mh-mumbai-mandwa',
    departureTerminalCode: 'MH-BOM-GW',
    arrivalTerminalCode: 'MH-MND-JETTY',
    departurePortName: 'Mumbai (Gateway of India)',
    arrivalPortName: 'Mandwa Jetty (Alibaug)',
    regionName: 'Maharashtra',
    stateCode: 'MH',
    knownOperators: ['Authorized Harbour Ferry & Ro-Pax Operators'],
    passengerCategories: ['Adult', 'Child', 'Vehicle (Ro-Pax)'],
    approxCrossingMinutes: null,
    seasonalNotes: 'Passenger catamaran services typically suspend or reduce operations during peak monsoon (Jun–Sep).',
    bookingConditions: 'Live departure times and fares require authorized operator API.',
    liveBookingStatus: 'PROVIDER_NOT_CONFIGURED',
    officialInfoUrl: 'https://www.maharashtratourism.gov.in/',
    sourceStatus: 'VERIFIED_REFERENCE_DATA',
  },
  {
    routeSlug: 'mh-mumbai-elephanta',
    departureTerminalCode: 'MH-BOM-GW',
    arrivalTerminalCode: 'MH-ELP-JETTY',
    departurePortName: 'Mumbai (Gateway of India)',
    arrivalPortName: 'Elephanta Island',
    regionName: 'Maharashtra',
    stateCode: 'MH',
    knownOperators: ['Authorized Mumbai Harbour Boat Operators'],
    passengerCategories: ['Adult', 'Child'],
    approxCrossingMinutes: null,
    seasonalNotes: 'Elephanta Caves generally remain closed on Mondays; confirm locally before sailing.',
    bookingConditions: 'Tickets are issued directly at authorized harbour counters / partner portals.',
    liveBookingStatus: 'PROVIDER_NOT_CONFIGURED',
    officialInfoUrl: 'https://www.maharashtratourism.gov.in/',
    sourceStatus: 'VERIFIED_REFERENCE_DATA',
  },
  {
    routeSlug: 'kl-ernakulam-fortkochi',
    departureTerminalCode: 'KL-COK-WHARF',
    arrivalTerminalCode: 'KL-FKO-JETTY',
    departurePortName: 'Ernakulam Boat Jetty',
    arrivalPortName: 'Fort Kochi Ferry Terminal',
    regionName: 'Kerala',
    stateCode: 'KL',
    knownOperators: ['State Water Transport Department (SWTD)', 'Kochi Water Metro (authorized urban operator)'],
    passengerCategories: ['Adult', 'Child'],
    approxCrossingMinutes: null,
    seasonalNotes: 'Operates year-round subject to local harbour advisories.',
    bookingConditions: 'Public harbour ferry; live ticketing API not integrated.',
    liveBookingStatus: 'PROVIDER_NOT_CONFIGURED',
    officialInfoUrl: 'https://www.keralatourism.org/',
    sourceStatus: 'VERIFIED_REFERENCE_DATA',
  },
  {
    routeSlug: 'ga-oldgoa-divar',
    departureTerminalCode: 'GA-PNJ-JETTY',
    arrivalTerminalCode: 'GA-DVR-JETTY',
    departurePortName: 'Panaji / Old Goa Ferry Point',
    arrivalPortName: 'Divar Island',
    regionName: 'Goa',
    stateCode: 'GA',
    knownOperators: ['River Navigation Department, Govt. of Goa'],
    passengerCategories: ['Foot Passenger', 'Two-Wheeler', 'Four-Wheeler'],
    approxCrossingMinutes: null,
    seasonalNotes: 'Public Ro-Ro river ferry crossings across the Mandovi River.',
    bookingConditions: 'State river ferry service; confirm operating windows locally.',
    liveBookingStatus: 'PROVIDER_NOT_CONFIGURED',
    officialInfoUrl: 'https://goatourism.gov.in/',
    sourceStatus: 'VERIFIED_REFERENCE_DATA',
  },
  {
    routeSlug: 'as-nimatighat-majuli',
    departureTerminalCode: 'AS-NMT-GHAT',
    arrivalTerminalCode: 'AS-KML-GHAT',
    departurePortName: 'Nimati Ghat (Jorhat)',
    arrivalPortName: 'Kamalabari Ghat (Majuli Island)',
    regionName: 'Assam',
    stateCode: 'AS',
    knownOperators: ['Inland Water Transport (IWT) Assam'],
    passengerCategories: ['Foot Passenger', 'Two-Wheeler', 'Four-Wheeler'],
    approxCrossingMinutes: null,
    seasonalNotes: 'Brahmaputra water levels heavily impact sailing schedules, especially during monsoon.',
    bookingConditions: 'Check IWT Assam official advisories before departure.',
    liveBookingStatus: 'PROVIDER_NOT_CONFIGURED',
    officialInfoUrl: 'https://tourism.assam.gov.in/',
    sourceStatus: 'VERIFIED_REFERENCE_DATA',
  },
];
