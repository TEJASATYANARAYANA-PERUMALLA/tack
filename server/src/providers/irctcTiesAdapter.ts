import { env } from '../config/env.ts';
import { IRCTC_TIES_POLICY_URL } from '../../../src/data/icpbDirectory.ts';
import type {
  ProviderAdapterResult,
  ProviderHealthReport,
  TrainBookingProviderAdapter,
  TrainEnquiryProviderAdapter,
} from './types.ts';

export const IRCTC_EXTERNAL_BOOKING_URL = 'https://www.irctc.co.in/';

export const IRCTC_TIES_POLICY_METADATA = {
  policyKey: 'irctc_ties_2025_v2_1',
  title: 'IRCTC Train Information Enquiry Scheme (TIES) Policy',
  edition: 'Edition 2025',
  version: 'Version 2.1',
  effectiveDate: '2025-09-20',
  policyUrl: IRCTC_TIES_POLICY_URL,
  bookingPermittedUnderTies: false,
  allowedEnquiryFeatures: [
    'trains_between_stations',
    'train_schedules',
    'available_journey_classes',
    'accommodation_availability_and_fare_enquiry',
    'cluster_stations',
    'boarding_stations',
    'pnr_enquiry',
  ],
} as const;

/**
 * A. IRCTC TIES Train Information Enquiry Adapter (Edition 2025, Version 2.1, effective 20 Sep 2025).
 * STRICT REGULATORY SEPARATION: TIES is ENQUIRY ONLY. Ticket booking is NEVER permitted via this adapter.
 */
export class IrctcTiesEnquiryAdapter implements TrainEnquiryProviderAdapter {
  readonly code = 'irctc_ties_enquiry';
  readonly name = 'IRCTC TIES Train Enquiry (v2.1)';
  readonly category = 'Railways IRCTC TIES Enquiry' as const;
  readonly envVarNames = ['IRCTC_TIES_API_KEY', 'IRCTC_TIES_BASE_URL', 'IRCTC_TIES_APPROVED'] as const;
  readonly environment = 'sandbox' as const;
  readonly supportsDirectBooking = false;
  readonly supportsCancellation = false;
  readonly bookingPermitted = false as const;

  isConfigured(): boolean {
    return Boolean(env.providers.irctcTiesApiKey.trim() && env.providers.irctcTiesApproved);
  }

  hasKeyWithoutApproval(): boolean {
    return Boolean(env.providers.irctcTiesApiKey.trim() && !env.providers.irctcTiesApproved);
  }

  private buildUnavailableResult(actionLabel: string): ProviderAdapterResult<Record<string, unknown>> {
    const pending = this.hasKeyWithoutApproval();
    return {
      status: pending ? 'PROVIDER_UNAVAILABLE' : 'NOT_CONFIGURED',
      dataSourceStatus: pending ? 'PROVIDER_ACCESS_PENDING' : 'PROVIDER_NOT_CONFIGURED',
      source: 'unavailable',
      provider: this.name,
      environment: this.environment,
      searchTimestamp: new Date().toISOString(),
      quoteExpiresAt: null,
      errorCode: pending ? 'PROVIDER_ACCESS_PENDING' : 'NOT_CONFIGURED',
      message: pending
        ? `IRCTC TIES approval is pending (set IRCTC_TIES_APPROVED=true after official registration). ${actionLabel} cannot return live data yet.`
        : `PROVIDER_NOT_CONFIGURED: ${actionLabel} requires authorized IRCTC TIES v2.1 registration and credentials (IRCTC_TIES_API_KEY). Zero scraping or fabricated schedules are used.`,
      data: null,
    };
  }

  async healthCheck(): Promise<ProviderHealthReport> {
    const pending = this.hasKeyWithoutApproval();
    const configured = this.isConfigured();
    return {
      providerCode: this.code,
      name: this.name,
      category: this.category,
      environment: this.environment,
      configured,
      status: configured ? 'UNAVAILABLE' : 'NOT_CONFIGURED',
      dataSourceStatus: configured
        ? 'PROVIDER_ACCESS_PENDING'
        : pending
          ? 'PROVIDER_ACCESS_PENDING'
          : 'PROVIDER_NOT_CONFIGURED',
      latencyMs: 0,
      errorCode: configured ? 'PARTNER_ACCESS_REQUIRED' : pending ? 'PROVIDER_ACCESS_PENDING' : 'NOT_CONFIGURED',
      message: configured
        ? 'IRCTC TIES credentials configured; bind approved TIES v2.1 endpoint contract to activate live enquiry (booking remains strictly disabled).'
        : pending
          ? 'IRCTC_TIES_API_KEY detected, awaiting official TIES v2.1 approval confirmation.'
          : 'IRCTC TIES v2.1 enquiry credentials not configured. Ticket booking is prohibited under TIES.',
      checkedAt: new Date().toISOString(),
    };
  }

  async trainsBetweenStations(params: { fromCode: string; toCode: string; date?: string }) {
    return this.buildUnavailableResult(`Trains between stations (${params.fromCode.toUpperCase()} → ${params.toCode.toUpperCase()})`);
  }

  async getTrainSchedule(params: { trainNumber: string }) {
    return this.buildUnavailableResult(`Train schedule enquiry (${params.trainNumber})`);
  }

  async checkAvailabilityAndFare(params: {
    trainNumber: string;
    fromCode: string;
    toCode: string;
    date: string;
    journeyClass: string;
    quota?: string;
  }) {
    return this.buildUnavailableResult(
      `Accommodation availability & fare enquiry (${params.trainNumber} ${params.fromCode}→${params.toCode} ${params.journeyClass})`
    );
  }

  async getClusterOrBoardingStations(params: { stationCode: string; kind: 'cluster' | 'boarding' }) {
    return this.buildUnavailableResult(`${params.kind === 'cluster' ? 'Cluster' : 'Boarding'} stations for ${params.stationCode.toUpperCase()}`);
  }

  async pnrEnquiry(params: { pnrNumber: string }) {
    const cleanPnr = params.pnrNumber.replace(/\D/g, '');
    if (cleanPnr.length !== 10) {
      return {
        status: 'ERROR' as const,
        dataSourceStatus: 'NO_VERIFIED_SERVICE_FOUND' as const,
        source: 'unavailable' as const,
        provider: this.name,
        environment: this.environment,
        searchTimestamp: new Date().toISOString(),
        quoteExpiresAt: null,
        errorCode: 'INVALID_REQUEST' as const,
        message: 'PNR enquiry requires a valid 10-digit PNR number.',
        data: null,
      };
    }
    return this.buildUnavailableResult(`PNR enquiry (${cleanPnr.slice(0, 3)}*******)`);
  }

  /** Explicit guardrail if any caller ever attempts ticket booking on the TIES adapter. */
  rejectBookingAttempt(): ProviderAdapterResult<Record<string, unknown>> {
    return {
      status: 'ERROR',
      dataSourceStatus: 'PROVIDER_ACCESS_PENDING',
      source: 'unavailable',
      provider: this.name,
      environment: this.environment,
      searchTimestamp: new Date().toISOString(),
      quoteExpiresAt: null,
      errorCode: 'TIES_ENQUIRY_ONLY',
      message:
        'Ticket booking is strictly prohibited under IRCTC TIES Policy (Edition 2025, Version 2.1, effective 20 September 2025). Use an authorized IRCTC booking partner or official checkout.',
      data: {
        bookingPermitted: false,
        externalAuthorizedBookingUrl: IRCTC_EXTERNAL_BOOKING_URL,
        policyUrl: IRCTC_TIES_POLICY_URL,
      },
    };
  }
}

/**
 * B. Separate Authorized Railway Ticket Booking Adapter.
 * Strictly isolated from TIES enquiry. Only activatable after explicit IRCTC / authorized partner
 * commercial approval, credentials, and contract integration.
 */
export class AuthorizedRailBookingAdapter implements TrainBookingProviderAdapter {
  readonly code = 'rail_authorized_booking';
  readonly name = 'Authorized Indian Railways Booking Partner';
  readonly category = 'Railways Authorized Booking' as const;
  readonly envVarNames = ['RAIL_BOOKING_API_KEY', 'RAIL_BOOKING_APPROVED'] as const;
  readonly environment = 'sandbox' as const;
  readonly supportsDirectBooking = false;
  readonly supportsCancellation = false;

  isConfigured(): boolean {
    return Boolean(env.providers.railBookingApiKey.trim());
  }

  isBookingApproved(): boolean {
    return Boolean(env.providers.railBookingApiKey.trim() && env.providers.railBookingApproved);
  }

  async healthCheck(): Promise<ProviderHealthReport> {
    const approved = this.isBookingApproved();
    return {
      providerCode: this.code,
      name: this.name,
      category: this.category,
      environment: this.environment,
      configured: this.isConfigured(),
      status: 'NOT_CONFIGURED',
      dataSourceStatus: approved ? 'PROVIDER_ACCESS_PENDING' : 'PROVIDER_NOT_CONFIGURED',
      latencyMs: 0,
      errorCode: 'TRAIN_BOOKING_NOT_CONFIGURED',
      message: approved
        ? 'Approval flag set; bind approved IRCTC/PSP ticketing contract before accepting live rail bookings.'
        : 'TRAIN_BOOKING_NOT_CONFIGURED: Separate IRCTC or authorized booking partner approval is required. TIES cannot be used to book tickets.',
      checkedAt: new Date().toISOString(),
    };
  }

  async createBooking(): Promise<ProviderAdapterResult<Record<string, unknown>>> {
    return {
      status: 'NOT_CONFIGURED',
      dataSourceStatus: this.isBookingApproved() ? 'PROVIDER_ACCESS_PENDING' : 'PROVIDER_NOT_CONFIGURED',
      source: 'unavailable',
      provider: this.name,
      environment: this.environment,
      searchTimestamp: new Date().toISOString(),
      quoteExpiresAt: null,
      errorCode: 'TRAIN_BOOKING_NOT_CONFIGURED',
      message:
        'TRAIN_BOOKING_NOT_CONFIGURED: TripMate AI does not hold active rail ticketing approval. Tickets are never marked booked without live supplier confirmation. Book via official IRCTC portal.',
      data: {
        booked: false,
        externalAuthorizedBookingUrl: IRCTC_EXTERNAL_BOOKING_URL,
      },
    };
  }
}

export const irctcTiesEnquiryAdapter = new IrctcTiesEnquiryAdapter();
export const railBookingAdapter = new AuthorizedRailBookingAdapter();
