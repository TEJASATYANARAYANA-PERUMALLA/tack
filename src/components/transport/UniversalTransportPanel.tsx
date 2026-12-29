import React, { useState, useEffect, useCallback } from 'react';
import {
  Plane,
  TrainFront,
  BusFront,
  CarFront,
  Ship,
  MapPin,
  ArrowRight,
  AlertTriangle,
  Loader2,
  Map as MapIcon,
  Info,
  Navigation,
} from 'lucide-react';
import { apiClient } from '../../services/apiClient';
import { TripMateMap } from '../maps/TripMateMap';
import type { SelectedPlaceInfo } from '../maps/PlacesAutocompleteInput';

export interface HubSummary {
  id: string;
  code: string;
  name: string;
  city: string;
  stateCode: string;
  hubType: 'airport' | 'railway_station' | 'bus_terminal' | 'ferry_terminal';
  lat: number;
  lng: number;
  straightLineKm: number;
  estimatedRoadKm: number;
  estimatedRoadMinutes: number;
  transferEstimateSource: string;
  hubSource: string;
}

interface JourneySegment {
  order: number;
  mode: string;
  fromLabel: string;
  fromCode?: string;
  toLabel: string;
  toCode?: string;
  distanceKm?: number;
  estimatedDurationLabel?: string;
  dataKind: string;
  providerStatus: string;
  notes: string;
}

interface MultimodalJourney {
  id: string;
  label: string;
  summary: string;
  primaryMode: 'flight' | 'train' | 'bus' | 'ferry' | 'road';
  isDirect: boolean;
  providerStatus: string;
  providerName: string;
  segments: JourneySegment[];
  confirmedSchedule: boolean;
  confirmedFareINR: number | null;
  transferNotice: string;
}

interface DiscoveryResponse {
  origin: {
    name: string;
    district?: string;
    stateName?: string;
    formattedAddress: string;
    lat: number | null;
    lng: number | null;
    source: string;
    isInternational: boolean;
    ambiguousMatches?: Array<{ slug: string; name: string; district: string; stateName: string }>;
  };
  destination: {
    name: string;
    district?: string;
    stateName?: string;
    formattedAddress: string;
    lat: number | null;
    lng: number | null;
    source: string;
    isInternational: boolean;
    ambiguousMatches?: Array<{ slug: string; name: string; district: string; stateName: string }>;
  };
  originHubs: {
    airports: HubSummary[];
    railwayStations: HubSummary[];
    busTerminals: HubSummary[];
    ferryTerminals: HubSummary[];
  };
  destinationHubs: {
    airports: HubSummary[];
    railwayStations: HubSummary[];
    busTerminals: HubSummary[];
    ferryTerminals: HubSummary[];
  };
  straightLineDistanceKm: number | null;
  roadRoute: {
    available: boolean;
    distanceMeters?: number;
    duration?: string;
    source: string;
  };
  providerStatuses: Record<string, { status: string; provider: string; message: string }>;
  journeys: MultimodalJourney[];
  disclaimer: string;
}

interface UniversalTransportPanelProps {
  origin: string;
  destination: string;
  originHint?: SelectedPlaceInfo | null;
  destinationHint?: SelectedPlaceInfo | null;
  focusMode?: 'all' | 'train' | 'bus' | 'flight';
  title?: string;
  compact?: boolean;
}

function toHintPayload(place?: SelectedPlaceInfo | null) {
  if (!place?.location) return undefined;
  return {
    name: place.city || place.name,
    lat: place.location.lat,
    lng: place.location.lng,
    placeId: place.placeId,
    formattedAddress: place.formattedAddress,
    stateName: place.region,
    district: place.city,
    countryCode: place.countryCode,
  };
}

function formatMins(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h <= 0) return `~${m}m`;
  return m > 0 ? `~${h}h ${m}m` : `~${h}h`;
}

function ModeIcon({ mode, className = 'w-4 h-4' }: { mode: string; className?: string }) {
  switch (mode) {
    case 'flight':
      return <Plane className={className} />;
    case 'train':
      return <TrainFront className={className} />;
    case 'bus':
      return <BusFront className={className} />;
    case 'ferry':
      return <Ship className={className} />;
    case 'drive':
    case 'taxi':
    case 'local_transfer':
      return <CarFront className={className} />;
    default:
      return <Navigation className={className} />;
  }
}

function HubCard({
  heading,
  icon,
  hubs,
}: {
  heading: string;
  icon: React.ReactNode;
  hubs: HubSummary[];
}) {
  if (hubs.length === 0) return null;
  const top = hubs[0];
  return (
    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1.5">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 flex items-center gap-1.5">
        {icon} {heading}
      </p>
      <p className="text-xs font-bold text-[#0b1f3a] leading-snug">
        {top.name}{' '}
        <span className="font-mono text-[#1d4ed8]">({top.code})</span>
      </p>
      <p className="text-[11px] text-slate-600 font-mono tabular-nums">
        ~{top.estimatedRoadKm} km road est. · {formatMins(top.estimatedRoadMinutes)} ({top.straightLineKm} km air)
      </p>
      {hubs.length > 1 && (
        <p className="text-[10px] text-slate-500">
          Alt: {hubs.slice(1).map((h) => `${h.city} (${h.code}, ~${h.estimatedRoadKm} km)`).join(' · ')}
        </p>
      )}
    </div>
  );
}

export function UniversalTransportPanel({
  origin,
  destination,
  originHint,
  destinationHint,
  focusMode = 'all',
  title = 'Universal Route & Nearest Hub Intelligence',
  compact = false,
}: UniversalTransportPanelProps) {
  const [data, setData] = useState<DiscoveryResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showMap, setShowMap] = useState(false);

  const canQuery = origin.trim().length >= 2 && destination.trim().length >= 2;

  const runDiscovery = useCallback(async () => {
    if (!canQuery) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.discoverTransport({
        origin: origin.trim(),
        destination: destination.trim(),
        originHint: toHintPayload(originHint),
        destinationHint: toHintPayload(destinationHint),
      });
      setData(res as unknown as DiscoveryResponse);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to discover transport hubs right now.');
    } finally {
      setLoading(false);
    }
  }, [canQuery, origin, destination, originHint, destinationHint]);

  useEffect(() => {
    if (!canQuery) {
      setData(null);
      return;
    }
    const timer = window.setTimeout(() => {
      void runDiscovery();
    }, 450);
    return () => window.clearTimeout(timer);
  }, [canQuery, runDiscovery]);

  if (!canQuery) {
    return (
      <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-5 text-sm text-slate-600 flex items-start gap-3">
        <Navigation className="w-5 h-5 text-[#1d4ed8] shrink-0 mt-0.5" />
        <div>
          <p className="font-semibold text-[#0b1f3a]">{title}</p>
          <p className="text-xs text-slate-500 mt-1">
            Enter any Indian city, district, hill station, town, or international destination (e.g.,{' '}
            <strong>Hyderabad → Araku Valley</strong>, <strong>Vijayawada → Lambasingi</strong>,{' '}
            <strong>Bengaluru → Coorg</strong>, <strong>Guwahati → Shillong</strong>) to discover
            nearest verified airports, railway stations, bus terminals, ferry ports, and multi-modal routes.
          </p>
        </div>
      </div>
    );
  }

  const orderedJourneys = data
    ? [...data.journeys].sort((a, b) => {
        if (focusMode === 'all') return 0;
        if (a.primaryMode === focusMode && b.primaryMode !== focusMode) return -1;
        if (b.primaryMode === focusMode && a.primaryMode !== focusMode) return 1;
        return 0;
      })
    : [];

  const mapStops = data
    ? [
        ...(data.origin.lat !== null && data.origin.lng !== null
          ? [
              {
                id: 'origin',
                query: data.origin.formattedAddress,
                label: `Origin: ${data.origin.name}`,
                category: 'destination' as const,
                sublabel: data.origin.formattedAddress,
                lat: data.origin.lat,
                lng: data.origin.lng,
              },
            ]
          : []),
        ...(data.destinationHubs.railwayStations[0]
          ? [
              {
                id: 'dest-rail',
                query: data.destinationHubs.railwayStations[0].name,
                label: `${data.destinationHubs.railwayStations[0].name} (${data.destinationHubs.railwayStations[0].code})`,
                category: 'airport' as const,
                sublabel: `Nearest rail hub · ~${data.destinationHubs.railwayStations[0].estimatedRoadKm} km est.`,
                lat: data.destinationHubs.railwayStations[0].lat,
                lng: data.destinationHubs.railwayStations[0].lng,
              },
            ]
          : []),
        ...(data.destination.lat !== null && data.destination.lng !== null
          ? [
              {
                id: 'destination',
                query: data.destination.formattedAddress,
                label: `Destination: ${data.destination.name}`,
                category: 'destination' as const,
                sublabel: data.destination.formattedAddress,
                lat: data.destination.lat,
                lng: data.destination.lng,
              },
            ]
          : []),
      ]
    : [];

  return (
    <section className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
      <div className="px-5 py-4 bg-gradient-to-r from-[#f7f9fc] to-white border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-[#1d4ed8] flex items-center gap-1.5">
            <Navigation className="w-3.5 h-3.5" /> {title}
          </p>
          <h2 className="text-base sm:text-lg font-bold text-[#0b1f3a] mt-0.5 flex flex-wrap items-center gap-2">
            <span>{data?.origin.name || origin}</span>
            <ArrowRight className="w-4 h-4 text-slate-400" />
            <span>{data?.destination.name || destination}</span>
            {data?.straightLineDistanceKm !== null && data?.straightLineDistanceKm !== undefined && (
              <span className="text-xs font-mono font-medium text-slate-500">
                · {data.straightLineDistanceKm} km straight-line
              </span>
            )}
          </h2>
          {data?.destination.formattedAddress && (
            <p className="text-xs text-slate-500 mt-0.5">{data.destination.formattedAddress}</p>
          )}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {mapStops.length >= 2 && (
            <button
              type="button"
              onClick={() => setShowMap((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <MapIcon className="w-3.5 h-3.5" />
              {showMap ? 'Hide Map' : 'Route Map'}
            </button>
          )}
          <button
            type="button"
            onClick={() => void runDiscovery()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#0b1f3a] text-white hover:bg-[#16345d] cursor-pointer"
          >
            {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Refresh'}
          </button>
        </div>
      </div>

      <div className="p-5 space-y-5">
        {loading && !data && (
          <div className="flex items-center gap-2 text-sm text-slate-500 py-4">
            <Loader2 className="w-4 h-4 animate-spin text-[#1d4ed8]" />
            Resolving coordinates and nearest verified transport hubs...
          </div>
        )}

        {error && (
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            {error}
          </div>
        )}

        {data && (
          <>
            {(data.origin.ambiguousMatches?.length || data.destination.ambiguousMatches?.length) ? (
              <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs text-[#0b1f3a] space-y-1">
                <p className="font-semibold flex items-center gap-1.5">
                  <Info className="w-3.5 h-3.5 text-[#1d4ed8]" /> Multiple places share this name
                </p>
                {data.destination.ambiguousMatches?.length ? (
                  <p>
                    Matches:{' '}
                    {data.destination.ambiguousMatches
                      .map((m) => `${m.name} (${m.district}, ${m.stateName})`)
                      .join(' · ')}{' '}
                    — include the state name or pick from Google Places autocomplete to switch.
                  </p>
                ) : null}
              </div>
            ) : null}

            {showMap && mapStops.length >= 2 && (
              <TripMateMap
                title={`Route preview: ${data.origin.name} → ${data.destination.name}`}
                stops={mapStops}
                heightClass="h-[340px]"
                autoComputeRoute
              />
            )}

            {/* Nearest verified hubs for destination */}
            {!data.destination.isInternational && (
              <div className="space-y-2.5">
                <h3 className="text-xs font-bold text-[#0b1f3a] uppercase tracking-wider flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#1d4ed8]" /> Nearest Verified Hubs for {data.destination.name}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <HubCard
                    heading="Nearest Airport"
                    icon={<Plane className="w-3.5 h-3.5 text-[#1d4ed8]" />}
                    hubs={data.destinationHubs.airports}
                  />
                  <HubCard
                    heading="Nearest Railway"
                    icon={<TrainFront className="w-3.5 h-3.5 text-emerald-700" />}
                    hubs={data.destinationHubs.railwayStations}
                  />
                  <HubCard
                    heading="Nearest Bus Terminal"
                    icon={<BusFront className="w-3.5 h-3.5 text-amber-700" />}
                    hubs={data.destinationHubs.busTerminals}
                  />
                  <HubCard
                    heading="Nearest Ferry / Port"
                    icon={<Ship className="w-3.5 h-3.5 text-sky-700" />}
                    hubs={data.destinationHubs.ferryTerminals}
                  />
                </div>
                {data.destination.lat === null && (
                  <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                    We accepted <strong>{data.destination.name}</strong>, though exact coordinates were not found offline.
                    Pick it from the autocomplete dropdown to compute exact nearest airports and stations.
                  </p>
                )}
              </div>
            )}

            {/* Multi-modal journey sequences */}
            {orderedJourneys.length > 0 && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-bold text-[#0b1f3a] uppercase tracking-wider">
                    Multi-Modal Journey Sequences ({orderedJourneys.length})
                  </h3>
                  {data.roadRoute.available && data.roadRoute.distanceMeters && (
                    <span className="text-[11px] font-mono text-emerald-700 font-medium">
                      Live Google Road Route: {Math.round(data.roadRoute.distanceMeters / 1000)} km · {data.roadRoute.duration}
                    </span>
                  )}
                </div>

                <div className={compact ? 'space-y-2.5' : 'grid grid-cols-1 lg:grid-cols-2 gap-3'}>
                  {orderedJourneys.map((journey) => {
                    const isFocused = focusMode !== 'all' && journey.primaryMode === focusMode;
                    return (
                      <div
                        key={journey.id}
                        className={`p-4 rounded-xl border space-y-2.5 ${
                          isFocused
                            ? 'border-[#1d4ed8] bg-blue-50/40'
                            : 'border-slate-200 bg-white'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="w-8 h-8 rounded-lg bg-[#eff6ff] text-[#1d4ed8] flex items-center justify-center shrink-0">
                              <ModeIcon mode={journey.primaryMode} />
                            </span>
                            <div>
                              <p className="text-sm font-bold text-[#0b1f3a]">{journey.label}</p>
                              <p className="text-xs text-slate-600">{journey.summary}</p>
                            </div>
                          </div>
                          <span
                            className={`text-[10px] font-mono font-semibold px-2 py-0.5 rounded border shrink-0 ${
                              journey.providerStatus === 'LIVE_OK'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-amber-50 text-amber-800 border-amber-200'
                            }`}
                          >
                            {journey.providerStatus}
                          </span>
                        </div>

                        <ol className="space-y-1.5 pl-1">
                          {journey.segments.map((seg) => (
                            <li key={seg.order} className="text-xs text-slate-700 flex items-start gap-2">
                              <span className="text-[10px] font-mono text-slate-400 mt-0.5">{seg.order}.</span>
                              <div className="min-w-0 flex-1">
                                <span className="font-semibold text-[#0b1f3a]">{seg.fromLabel}</span>
                                {' → '}
                                <span className="font-semibold text-[#0b1f3a]">{seg.toLabel}</span>
                                {seg.distanceKm ? (
                                  <span className="text-slate-500 font-mono">
                                    {' '}({seg.distanceKm} km{seg.estimatedDurationLabel ? `, ${seg.estimatedDurationLabel}` : ''})
                                  </span>
                                ) : null}
                                <p className="text-[11px] text-slate-500 leading-snug">{seg.notes}</p>
                              </div>
                            </li>
                          ))}
                        </ol>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <p className="text-[11px] text-slate-500 bg-slate-50 border border-slate-200/80 rounded-lg px-3 py-2 flex items-start gap-2">
              <Info className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
              <span>{data.disclaimer}</span>
            </p>
          </>
        )}
      </div>
    </section>
  );
}
