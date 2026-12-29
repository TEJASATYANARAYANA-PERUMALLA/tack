import crypto from 'node:crypto';
import dotenv from 'dotenv';

dotenv.config();

const parseList = (raw?: string): string[] =>
  (raw ?? '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

export type ProviderEnvMode = 'sandbox' | 'production';

const parseEnvMode = (raw?: string): ProviderEnvMode =>
  raw?.trim().toLowerCase() === 'production' ? 'production' : 'sandbox';

/**
 * Trims stray whitespace/newlines and strips accidental wrapping quotes from
 * server-side environment secrets (never logs or returns raw values in APIs).
 */
export function sanitizeSecret(raw?: string): string {
  const trimmed = (raw ?? '').trim();
  if (
    trimmed.length >= 2 &&
    ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'")))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

const PLACEHOLDER_SECRET_PATTERNS = [
  /^my[_-]/i,
  /^your[_-]/i,
  /^replace[_-]/i,
  /^insert[_-]/i,
  /^paste[_-]/i,
  /^changeme$/i,
  /^todo$/i,
  /^example/i,
  /^test[_-]?placeholder/i,
  /_here$/i,
  /^<.*>$/,
  /^\*+$/,
];

export function isPlaceholderSecret(raw?: string): boolean {
  const cleaned = sanitizeSecret(raw);
  if (!cleaned) return false;
  return PLACEHOLDER_SECRET_PATTERNS.some((re) => re.test(cleaned));
}

/**
 * Reads an optional server-side secret, checking canonical name first and any
 * legacy aliases after. Rejects empty or placeholder values cleanly so callers
 * never send fake credentials to external APIs.
 */
export function readOptionalSecret(...envNames: string[]): string {
  for (const name of envNames) {
    const cleaned = sanitizeSecret(process.env[name]);
    if (cleaned && !isPlaceholderSecret(cleaned)) {
      return cleaned;
    }
  }
  return '';
}

export const env = {
  nodeEnv: process.env['NODE_ENV'] ?? 'development',
  isProduction: process.env['NODE_ENV'] === 'production',
  port: Number(process.env['PORT'] ?? 3000),
  appUrl: process.env['APP_URL'] ?? 'http://localhost:3000',
  allowedOrigins: parseList(process.env['ALLOWED_ORIGINS']),
  adminEmails: new Set(parseList(process.env['ADMIN_EMAILS'])),
  firebaseCheckRevoked: process.env['FIREBASE_CHECK_REVOKED'] === 'true',
  firebaseStorageBucket: sanitizeSecret(process.env['FIREBASE_STORAGE_BUCKET']),
  geminiApiKey: readOptionalSecret('GEMINI_API_KEY'),
  geminiTextModel: 'gemini-helium',
  geminiFastModel: 'gemini-3.5-flash-lite',
  geminiLiveModel: (() => {
    const raw = (process.env['GEMINI_LIVE_MODEL'] ?? '').trim();
    return /^[a-zA-Z0-9._-]{3,80}$/.test(raw) ? raw : 'gemini-4-live';
  })(),
  voiceSessionMaxSeconds: 600,
  voiceMaxConcurrentSessions: (() => {
    const raw = (process.env['VOICE_MAX_CONCURRENT_SESSIONS'] ?? '').trim();
    if (!raw) return 1;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed >= 1 && parsed <= 200 ? Math.floor(parsed) : 1;
  })(),
  providers: {
    duffelApiKey: readOptionalSecret('DUFFEL_API_KEY'),
    duffelEnv: parseEnvMode(process.env['DUFFEL_ENVIRONMENT']),
    amadeusClientId: readOptionalSecret('AMADEUS_CLIENT_ID'),
    amadeusClientSecret: readOptionalSecret('AMADEUS_CLIENT_SECRET'),
    railPartnerApiKey: readOptionalSecret('RAIL_PARTNER_API_KEY'),
    irctcTiesApiKey: readOptionalSecret('IRCTC_TIES_API_KEY'),
    irctcTiesBaseUrl: sanitizeSecret(process.env['IRCTC_TIES_BASE_URL']),
    irctcTiesApproved: process.env['IRCTC_TIES_APPROVED'] === 'true',
    railBookingApiKey: readOptionalSecret('RAIL_BOOKING_API_KEY'),
    railBookingApproved: process.env['RAIL_BOOKING_APPROVED'] === 'true',
    busPartnerApiKey: readOptionalSecret('BUS_PARTNER_API_KEY'),
    redbusApiKey: readOptionalSecret('REDBUS_API_KEY'),
    abhibusApiKey: readOptionalSecret('ABHIBUS_API_KEY'),
    ferryPartnerApiKey: readOptionalSecret('FERRY_PARTNER_API_KEY'),
    taxiPartnerApiKey: readOptionalSecret('TAXI_PARTNER_API_KEY'),
    // Canonical: BOOKING_API_TOKEN (legacy fallback: HOTEL_PARTNER_API_KEY)
    bookingApiToken: readOptionalSecret('BOOKING_API_TOKEN', 'HOTEL_PARTNER_API_KEY'),
    bookingAffiliateId: readOptionalSecret('BOOKING_AFFILIATE_ID'),
    bookingEnv: parseEnvMode(process.env['BOOKING_ENVIRONMENT']),
    hotelPartnerApiKey: readOptionalSecret('BOOKING_API_TOKEN', 'HOTEL_PARTNER_API_KEY'),
    viatorApiKey: readOptionalSecret('VIATOR_API_KEY'),
    viatorEnv: parseEnvMode(process.env['VIATOR_ENVIRONMENT']),
    carRentalApiKey: readOptionalSecret('CAR_RENTAL_API_KEY'),
    // Canonical server proxy key: GOOGLE_MAPS_SERVER_KEY (legacy fallback: GOOGLE_MAPS_SERVER_API_KEY)
    googleMapsApiKey: readOptionalSecret('GOOGLE_MAPS_SERVER_KEY', 'GOOGLE_MAPS_SERVER_API_KEY'),
    // Canonical optional browser key: VITE_GOOGLE_MAPS_API_KEY (legacy fallback: GOOGLE_MAPS_BROWSER_KEY)
    googleMapsBrowserKey: readOptionalSecret('VITE_GOOGLE_MAPS_API_KEY', 'GOOGLE_MAPS_BROWSER_KEY'),
    get youtubeApiKey(): string {
      return getYouTubeApiKey();
    },
    get vimeoAccessToken(): string {
      return getVimeoAccessToken();
    },
    videoCacheTtlHours: (() => {
      const parsed = Number(process.env['VIDEO_CACHE_TTL_HOURS'] ?? 24);
      return Number.isFinite(parsed) && parsed >= 1 && parsed <= 720 ? Math.floor(parsed) : 24;
    })(),
    videoRateLimitPerMin: (() => {
      const parsed = Number(process.env['VIDEO_RATE_LIMIT_PER_MIN'] ?? 30);
      return Number.isFinite(parsed) && parsed >= 5 && parsed <= 300 ? Math.floor(parsed) : 30;
    })(),
    razorpayKeyId: readOptionalSecret('RAZORPAY_KEY_ID'),
    razorpayKeySecret: readOptionalSecret('RAZORPAY_KEY_SECRET'),
    razorpayWebhookSecret: readOptionalSecret('RAZORPAY_WEBHOOK_SECRET'),
    exchangeRateApiKey: readOptionalSecret('EXCHANGE_RATE_API_KEY'),
    emailProviderApiKey: readOptionalSecret('EMAIL_PROVIDER_API_KEY'),
  },
};

export type VideoCredentialCheck = {
  configured: boolean;
  validFormat: boolean;
  status: 'CONFIGURED' | 'MISSING_CREDENTIALS' | 'INVALID_FORMAT';
  reason?: string;
};

/**
 * Validates that a YouTube Data API v3 key is non-empty, not a placeholder,
 * contains no whitespace, and matches expected Google API key characters.
 */
export function validateYouTubeApiKeyFormat(raw?: string): VideoCredentialCheck {
  const cleaned = sanitizeSecret(raw);
  if (!cleaned) {
    return {
      configured: false,
      validFormat: false,
      status: 'MISSING_CREDENTIALS',
      reason: 'YOUTUBE_API_KEY is not set in server environment Secrets.',
    };
  }
  if (isPlaceholderSecret(cleaned)) {
    return {
      configured: true,
      validFormat: false,
      status: 'INVALID_FORMAT',
      reason: 'YOUTUBE_API_KEY appears to be a placeholder value, not a real API key.',
    };
  }
  if (/\s/.test(cleaned) || cleaned.length < 20 || !/^[A-Za-z0-9_-]+$/.test(cleaned)) {
    return {
      configured: true,
      validFormat: false,
      status: 'INVALID_FORMAT',
      reason: 'YOUTUBE_API_KEY format is invalid (expected a single token without spaces).',
    };
  }
  return {
    configured: true,
    validFormat: true,
    status: 'CONFIGURED',
  };
}

export function getYouTubeApiKey(): string {
  const check = validateYouTubeApiKeyFormat(process.env['YOUTUBE_API_KEY']);
  return check.validFormat ? sanitizeSecret(process.env['YOUTUBE_API_KEY']) : '';
}

export function getVimeoAccessToken(): string {
  return readOptionalSecret('VIMEO_ACCESS_TOKEN');
}

export function getVideoCredentialsHealth(): {
  youtube: VideoCredentialCheck;
  vimeo: { configured: boolean; status: 'CONFIGURED' | 'MISSING_CREDENTIALS' };
  wikimediaCommons: { configured: true; status: 'NO_KEY_REQUIRED' };
  internetArchive: { configured: true; status: 'NO_KEY_REQUIRED' };
  cacheTtlHours: number;
  rateLimitPerMin: number;
} {
  return {
    youtube: validateYouTubeApiKeyFormat(process.env['YOUTUBE_API_KEY']),
    vimeo: getVimeoAccessToken()
      ? { configured: true, status: 'CONFIGURED' }
      : { configured: false, status: 'MISSING_CREDENTIALS' },
    wikimediaCommons: { configured: true, status: 'NO_KEY_REQUIRED' },
    internetArchive: { configured: true, status: 'NO_KEY_REQUIRED' },
    cacheTtlHours: env.providers.videoCacheTtlHours,
    rateLimitPerMin: env.providers.videoRateLimitPerMin,
  };
}

export function hasRazorpayCredentials(): boolean {
  return Boolean(env.providers.razorpayKeyId && env.providers.razorpayKeySecret);
}

export function isAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  return env.adminEmails.has(email.trim().toLowerCase());
}

// Single process-scoped CSPRNG fallback for development/preview so signed document URLs
// and QR ticket signatures remain consistent across modules during a single server lifecycle.
const SHARED_EPHEMERAL_SIGNING_SECRET = crypto.randomBytes(32).toString('hex');

export function getDocumentSigningSecret(): string {
  const configured = readOptionalSecret('DOCUMENT_SIGNING_SECRET');
  if (configured.length >= 16) {
    return configured;
  }
  if (env.isProduction) {
    throw new Error(
      'DOCUMENT_SIGNING_SECRET (minimum 16 characters) must be configured in production.'
    );
  }
  return SHARED_EPHEMERAL_SIGNING_SECRET;
}

