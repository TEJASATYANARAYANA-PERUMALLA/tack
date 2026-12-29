import { INDIA_STATES_AND_UTS } from './indiaRegions.ts';

export const ICPB_DIRECTORY_URL = 'https://icpb.in/indian-state-tourism';
export const INCREDIBLE_INDIA_PORTAL_URL = 'https://www.incredibleindia.gov.in/content/incredible-india.html';
export const IRCTC_TIES_POLICY_URL = 'https://contents.irctc.co.in/en/TIES_Policy.pdf';

export interface TourismBoardRecord {
  regionCode: string;
  regionName: string;
  regionType: 'state' | 'union_territory';
  boardName: string;
  officialWebsiteUrl: string;
  directorySourceUrl: string;
  retrievalStatus: 'VERIFIED_REFERENCE_DATA';
  verificationNote: string;
  lastVerifiedDate: string;
}

const BOARD_NAMES: Record<string, string> = {
  AP: 'Andhra Pradesh Tourism Development Corporation (APTDC)',
  AR: 'Department of Tourism, Government of Arunachal Pradesh',
  AS: 'Assam Tourism Development Corporation (ATDC)',
  BR: 'Bihar State Tourism Development Corporation (BSTDC)',
  CG: 'Chhattisgarh Tourism Board',
  GA: 'Department of Tourism, Government of Goa',
  GJ: 'Tourism Corporation of Gujarat Limited (TCGL)',
  HR: 'Haryana Tourism Corporation',
  HP: 'Himachal Pradesh Tourism Development Corporation (HPTDC)',
  JH: 'Department of Tourism, Government of Jharkhand',
  KA: 'Karnataka State Tourism Development Corporation (KSTDC)',
  KL: 'Kerala Tourism (Department of Tourism, Govt. of Kerala)',
  MP: 'Madhya Pradesh Tourism Board (MPTB)',
  MH: 'Maharashtra Tourism Development Corporation (MTDC)',
  MN: 'Department of Tourism, Government of Manipur',
  ML: 'Meghalaya Tourism (Department of Tourism)',
  MZ: 'Department of Tourism, Government of Mizoram',
  NL: 'Department of Tourism, Government of Nagaland',
  OD: 'Odisha Tourism Development Corporation (OTDC)',
  PB: 'Punjab Heritage & Tourism Promotion Board',
  RJ: 'Rajasthan Tourism Development Corporation (RTDC)',
  SK: 'Department of Tourism & Civil Aviation, Sikkim',
  TN: 'Tamil Nadu Tourism Development Corporation (TTDC)',
  TS: 'Telangana State Tourism Development Corporation (TSTDC)',
  TR: 'Tripura Tourism Development Corporation (TTDC)',
  UP: 'Uttar Pradesh Tourism (UPSTDC)',
  UK: 'Uttarakhand Tourism Development Board (UTDB)',
  WB: 'West Bengal Tourism Development Corporation (WBTDC)',
  AN: 'Directorate of Tourism, Andaman & Nicobar Administration',
  CH: 'Chandigarh Tourism (UT Administration)',
  DN: 'Department of Tourism, DNH & Daman and Diu',
  DL: 'Delhi Tourism & Transportation Development Corporation (DTTDC)',
  JK: 'Jammu & Kashmir Tourism Development Corporation (JKTDC)',
  LA: 'Department of Tourism, UT Ladakh',
  LD: 'Lakshadweep Tourism (SPORTS)',
  PY: 'Department of Tourism, Government of Puducherry',
};

export const OFFICIAL_REFERENCE_SOURCES = [
  {
    sourceKey: 'incredible_india',
    name: 'Incredible India (Ministry of Tourism, Govt. of India)',
    sourceType: 'national_portal' as const,
    sourceUrl: INCREDIBLE_INDIA_PORTAL_URL,
    accessMethod: 'official_reference_catalog_no_public_api',
    publicApiAvailable: false,
    bookingSupported: false,
    retrievalStatus: 'VERIFIED_REFERENCE_DATA' as const,
    policyNote:
      'Authoritative tourism discovery portal. No public booking or universal JSON API is assumed; automated scraping/CAPTCHA bypass is strictly disabled.',
  },
  {
    sourceKey: 'icpb_state_directory',
    name: 'India Convention Promotion Bureau — State Tourism Directory',
    sourceType: 'state_directory' as const,
    sourceUrl: ICPB_DIRECTORY_URL,
    accessMethod: 'official_reference_catalog_no_public_api',
    publicApiAvailable: false,
    bookingSupported: false,
    retrievalStatus: 'VERIFIED_REFERENCE_DATA' as const,
    policyNote:
      'Directory of official Indian State & UT tourism board portals. Reference directory only — not a live booking inventory provider.',
  },
  {
    sourceKey: 'irctc_ties_policy_2025_v2_1',
    name: 'IRCTC Train Information Enquiry Scheme (TIES) Policy',
    sourceType: 'regulatory_policy' as const,
    sourceUrl: IRCTC_TIES_POLICY_URL,
    accessMethod: 'regulatory_policy_reference',
    publicApiAvailable: false,
    bookingSupported: false,
    retrievalStatus: 'VERIFIED_REFERENCE_DATA' as const,
    policyNote:
      'Edition 2025, Version 2.1 (effective 20 September 2025). Strictly governs train information ENQUIRY only; ticket booking via TIES is NOT permitted.',
  },
];

export const ICPB_STATE_TOURISM_BOARDS: TourismBoardRecord[] = INDIA_STATES_AND_UTS.map((region) => ({
  regionCode: region.code,
  regionName: region.name,
  regionType: region.type,
  boardName: BOARD_NAMES[region.code] ?? `${region.name} Tourism Board`,
  officialWebsiteUrl: region.officialTourismUrl,
  directorySourceUrl: ICPB_DIRECTORY_URL,
  retrievalStatus: 'VERIFIED_REFERENCE_DATA',
  verificationNote: 'Official state/UT tourism reference URL listed in ICPB directory. Tourism portal only (not a booking API).',
  lastVerifiedDate: '2026-12-23',
}));

export function getTourismBoardByRegion(codeOrName: string): TourismBoardRecord | undefined {
  const q = codeOrName.trim().toLowerCase();
  if (!q) return undefined;
  const exact = ICPB_STATE_TOURISM_BOARDS.find(
    (b) => b.regionCode.toLowerCase() === q || b.regionName.toLowerCase() === q
  );
  if (exact) return exact;
  if (q.length < 3) return undefined;
  return ICPB_STATE_TOURISM_BOARDS.find((b) => b.regionName.toLowerCase().includes(q));
}
