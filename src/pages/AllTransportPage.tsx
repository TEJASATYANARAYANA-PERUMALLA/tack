import React, { useState, useEffect, useCallback } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import {
  Plane,
  TrainFront,
  BusFront,
  Ship,
  CarFront,
  ExternalLink,
  ShieldCheck,
  Loader2,
  ArrowRight,
  AlertCircle,
} from 'lucide-react';
import { apiClient } from '../services/apiClient';
import { PlacesAutocompleteInput, type SelectedPlaceInfo } from '../components/maps/PlacesAutocompleteInput';
import { TransportModeTabs } from '../components/transport/TransportModeTabs';
import { UniversalTransportPanel } from '../components/transport/UniversalTransportPanel';
import { Button } from '../components/ui/Button';

type CompareResponse = Awaited<ReturnType<typeof apiClient.compareTransport>>;

const PRESET_CORRIDORS = [
  { label: 'Hyderabad → Delhi', from: 'Hyderabad', to: 'Delhi' },
  { label: 'Vijayawada → Araku Valley', from: 'Vijayawada', to: 'Araku Valley' },
  { label: 'Kochi → Lakshadweep', from: 'Kochi', to: 'Lakshadweep' },
  { label: 'Port Blair → Havelock', from: 'Port Blair', to: 'Havelock Island' },
  { label: 'Bengaluru → Coorg', from: 'Bengaluru', to: 'Coorg' },
  { label: 'Delhi → Manali', from: 'Delhi', to: 'Manali' },
];

export function AllTransportPage() {
  const [params, setParams] = useSearchParams();
  const [origin, setOrigin] = useState(params.get('from') || 'Hyderabad');
  const [destination, setDestination] = useState(params.get('to') || 'Visakhapatnam');
  const [originHint, setOriginHint] = useState<SelectedPlaceInfo | null>(null);
  const [destinationHint, setDestinationHint] = useState<SelectedPlaceInfo | null>(null);
  const [departureDate, setDepartureDate] = useState(params.get('date') || '2027-01-14');
  const [passengers, setPassengers] = useState(Number(params.get('guests')) || 2);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<CompareResponse | null>(null);

  const runCompare = useCallback(
    async (o: string, d: string, oHint?: SelectedPlaceInfo | null, dHint?: SelectedPlaceInfo | null) => {
      if (o.trim().length < 2 || d.trim().length < 2) return;
      setLoading(true);
      setError(null);
      try {
        const res = await apiClient.compareTransport({
          origin: o.trim(),
          destination: d.trim(),
          departureDate,
          passengers,
          originHint: oHint
            ? {
                name: oHint.name,
                lat: oHint.location?.lat,
                lng: oHint.location?.lng,
                placeId: oHint.placeId,
                formattedAddress: oHint.formattedAddress,
                stateName: oHint.region,
                countryCode: oHint.countryCode,
              }
            : undefined,
          destinationHint: dHint
            ? {
                name: dHint.name,
                lat: dHint.location?.lat,
                lng: dHint.location?.lng,
                placeId: dHint.placeId,
                formattedAddress: dHint.formattedAddress,
                stateName: dHint.region,
                countryCode: dHint.countryCode,
              }
            : undefined,
        });
        setData(res);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to compare transport options right now.');
      } finally {
        setLoading(false);
      }
    },
    [departureDate, passengers]
  );

  useEffect(() => {
    void runCompare(origin, destination, originHint, destinationHint);
    // Run on initial mount and when route query params change explicitly
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const next = new URLSearchParams();
    next.set('from', origin.trim());
    next.set('to', destination.trim());
    next.set('date', departureDate);
    next.set('guests', String(passengers));
    setParams(next, { replace: true });
    void runCompare(origin, destination, originHint, destinationHint);
  };

  const applyPreset = (from: string, to: string) => {
    setOrigin(from);
    setDestination(to);
    setOriginHint(null);
    setDestinationHint(null);
    const next = new URLSearchParams();
    next.set('from', from);
    next.set('to', to);
    next.set('date', departureDate);
    next.set('guests', String(passengers));
    setParams(next, { replace: true });
    void runCompare(from, to, null, null);
  };

  const statusTone = (status: string) => {
    if (status === 'LIVE_PROVIDER_DATA') return 'text-emerald-700 bg-emerald-50 border-emerald-200';
    if (status === 'VERIFIED_REFERENCE_DATA') return 'text-blue-700 bg-blue-50 border-blue-200';
    if (status === 'ESTIMATED_TRANSFER') return 'text-amber-700 bg-amber-50 border-amber-200';
    if (status === 'TRAIN_BOOKING_NOT_CONFIGURED' || status === 'PROVIDER_ACCESS_PENDING') {
      return 'text-amber-800 bg-amber-50 border-amber-200';
    }
    return 'text-slate-600 bg-slate-100 border-slate-200';
  };

  return (
    <div className="bg-[#f7f9fc] min-h-screen pb-20">
      <div className="bg-[#0b1f3a] text-white py-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <TransportModeTabs
            active="all"
            from={origin}
            to={destination}
            date={departureDate}
            guests={passengers}
          />
          <p className="text-xs text-sky-200 font-medium mb-1">
            All Transport · Honest multi-provider status & verified hub connectivity
          </p>
          <h1 className="text-3xl font-bold tracking-tight">Compare all transport modes</h1>

          <form
            onSubmit={handleSubmit}
            className="mt-6 bg-white rounded-2xl p-5 text-[#0b1f3a] shadow-lg grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end"
          >
            <div>
              <label className="block text-xs text-slate-500 mb-1">Origin</label>
              <PlacesAutocompleteInput
                value={origin}
                onChange={(val) => {
                  setOrigin(val);
                  setOriginHint(null);
                }}
                onPlaceSelect={(place) => {
                  setOrigin(place.city || place.name);
                  setOriginHint(place);
                }}
                placeholder="City, airport, or station"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:border-[#1d4ed8] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Destination</label>
              <PlacesAutocompleteInput
                value={destination}
                onChange={(val) => {
                  setDestination(val);
                  setDestinationHint(null);
                }}
                onPlaceSelect={(place) => {
                  setDestination(place.city || place.name);
                  setDestinationHint(place);
                }}
                placeholder="Any town, hill station, or island"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:border-[#1d4ed8] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Travel date</label>
              <input
                type="date"
                value={departureDate}
                onChange={(e) => setDepartureDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Travelers</label>
              <select
                value={passengers}
                onChange={(e) => setPassengers(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <option key={n} value={n}>{n} Traveler(s)</option>
                ))}
              </select>
            </div>
            <Button type="submit" disabled={loading} fullWidth>
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Compare Modes'}
            </Button>
          </form>

          <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
            <span className="text-sky-200">Quick corridors:</span>
            {PRESET_CORRIDORS.map((c) => (
              <button
                key={c.label}
                type="button"
                onClick={() => applyPreset(c.from, c.to)}
                className="px-2.5 py-1 rounded-md bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 space-y-6">
        <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 flex items-start gap-3 text-xs text-blue-950">
          <ShieldCheck className="w-4 h-4 text-[#1d4ed8] shrink-0 mt-0.5" />
          <p>
            <strong>Strict data honesty:</strong> YatraSaathi AI never fabricates live fares, departure times, seat availability, or booking confirmations. Reference hubs and official tourism links are marked <span className="font-mono font-semibold">VERIFIED_REFERENCE_DATA</span>; road transfers are marked <span className="font-mono font-semibold">ESTIMATED_TRANSFER</span>; live partner APIs awaiting credentials report <span className="font-mono font-semibold">PROVIDER_NOT_CONFIGURED</span>.
          </p>
        </div>

        {error && (
          <div className="bg-red-50 border border-red-200 rounded-xl p-4 flex items-center gap-2 text-sm text-red-800">
            <AlertCircle className="w-4 h-4 shrink-0" />
            {error}
          </div>
        )}

        <UniversalTransportPanel
          origin={origin}
          destination={destination}
          originHint={originHint}
          destinationHint={destinationHint}
          title="Multi-Modal Route Sequence & Nearest Verified Hubs"
        />

        {data && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {/* Flights Card */}
            <article className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-lg bg-[#eff6ff] text-[#1d4ed8] flex items-center justify-center shrink-0">
                      <Plane className="w-4 h-4" />
                    </div>
                    <div>
                      <h2 className="text-base font-bold text-[#0b1f3a]">Flights</h2>
                      <p className="text-[11px] text-slate-500">Duffel & Amadeus adapters</p>
                    </div>
                  </div>
                  <span className={`px-2 py-0.5 text-[10px] font-mono font-semibold rounded border ${statusTone(data.modes.flights.status)}`}>
                    {data.modes.flights.status}
                  </span>
                </div>
                <ul className="space-y-1.5 text-xs text-slate-600">
                  {data.modes.flights.providers.map((p) => (
                    <li key={p.providerCode} className="flex items-center justify-between gap-2 border-b border-slate-100 pb-1 last:border-0">
                      <span className="font-medium text-slate-800">{p.name}</span>
                      <span className="font-mono text-[10px] text-slate-500">{p.configured ? 'Configured' : 'Needs key'}</span>
                    </li>
                  ))}
                </ul>
                <p className="text-[11px] text-slate-500">
                  9-step authorized booking workflow enforced before ticketing.
                </p>
              </div>
              <Link
                to={`/flights?from=${encodeURIComponent(origin)}&to=${encodeURIComponent(destination)}&date=${encodeURIComponent(departureDate)}&guests=${passengers}`}
                className="text-xs font-semibold text-[#1d4ed8] inline-flex items-center gap-1 hover:underline"
              >
                Open Flights <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </article>

            {/* Trains Card (IRCTC TIES v2.1 separated) */}
            <article className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                      <TrainFront className="w-4 h-4" />
                    </div>
                    <div>
                      <h2 className="text-base font-bold text-[#0b1f3a]">Trains (Indian Railways)</h2>
                      <p className="text-[11px] text-slate-500">IRCTC TIES v2.1 — Enquiry only</p>
                    </div>
                  </div>
                  <span className={`px-2 py-0.5 text-[10px] font-mono font-semibold rounded border ${statusTone(data.modes.trains.bookingStatus)}`}>
                    {data.modes.trains.bookingStatus}
                  </span>
                </div>
                <div className="text-xs text-slate-600 space-y-1.5">
                  <p>
                    <strong>Enquiry API:</strong>{' '}
                    <span className="font-mono text-[11px]">{data.modes.trains.enquiryProvider.dataSourceStatus || 'PROVIDER_NOT_CONFIGURED'}</span>
                  </p>
                  <p>
                    <strong>Ticket Booking:</strong> Prohibited under TIES v2.1. Requires separate authorized partner approval.
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-between gap-2">
                <Link
                  to={`/trains?from=${encodeURIComponent(origin)}&to=${encodeURIComponent(destination)}&date=${encodeURIComponent(departureDate)}&guests=${passengers}`}
                  className="text-xs font-semibold text-[#1d4ed8] inline-flex items-center gap-1 hover:underline"
                >
                  Open Trains <ArrowRight className="w-3.5 h-3.5" />
                </Link>
                <a
                  href={data.modes.trains.externalAuthorizedBookingUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-medium text-emerald-700 inline-flex items-center gap-1 hover:underline"
                >
                  Official IRCTC <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </article>

            {/* Buses Card */}
            <article className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
                      <BusFront className="w-4 h-4" />
                    </div>
                    <div>
                      <h2 className="text-base font-bold text-[#0b1f3a]">Buses</h2>
                      <p className="text-[11px] text-slate-500">redBus & AbhiBus authorized APIs</p>
                    </div>
                  </div>
                  <span className={`px-2 py-0.5 text-[10px] font-mono font-semibold rounded border ${statusTone(data.modes.buses.status)}`}>
                    {data.modes.buses.status}
                  </span>
                </div>
                <ul className="space-y-1.5 text-xs text-slate-600">
                  {data.modes.buses.providers.map((p) => (
                    <li key={p.providerCode} className="flex items-center justify-between gap-2 border-b border-slate-100 pb-1 last:border-0">
                      <span className="font-medium text-slate-800">{p.name}</span>
                      <span className="font-mono text-[10px] text-slate-500">{p.configured ? 'Configured' : 'Needs key'}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <Link
                to={`/buses?from=${encodeURIComponent(origin)}&to=${encodeURIComponent(destination)}&date=${encodeURIComponent(departureDate)}`}
                className="text-xs font-semibold text-[#1d4ed8] inline-flex items-center gap-1 hover:underline"
              >
                Open Buses <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </article>

            {/* Ferries Card */}
            <article className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-lg bg-sky-50 text-sky-700 flex items-center justify-center shrink-0">
                      <Ship className="w-4 h-4" />
                    </div>
                    <div>
                      <h2 className="text-base font-bold text-[#0b1f3a]">Ferries & Island Links</h2>
                      <p className="text-[11px] text-slate-500">Coastal & island reference corridors</p>
                    </div>
                  </div>
                  <span className={`px-2 py-0.5 text-[10px] font-mono font-semibold rounded border ${statusTone(data.modes.ferries.status)}`}>
                    {data.modes.ferries.status}
                  </span>
                </div>
                {data.modes.ferries.referenceRoutes.length > 0 ? (
                  <ul className="space-y-1.5 text-xs text-slate-700">
                    {data.modes.ferries.referenceRoutes.slice(0, 3).map((r) => (
                      <li key={r.routeSlug} className="border-b border-slate-100 pb-1 last:border-0">
                        <p className="font-semibold text-[#0b1f3a]">{r.departurePortName} → {r.arrivalPortName}</p>
                        <p className="text-[11px] text-slate-500">{r.regionName} · Live booking: {data.modes.ferries.liveBookingStatus}</p>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-slate-600">
                    No coastal or island ferry corridor matches this inland route.
                  </p>
                )}
              </div>
              <Link
                to={`/ferries?from=${encodeURIComponent(origin)}&to=${encodeURIComponent(destination)}`}
                className="text-xs font-semibold text-[#1d4ed8] inline-flex items-center gap-1 hover:underline"
              >
                Open Ferries <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </article>

            {/* Cars & Taxis Card */}
            <article className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                      <CarFront className="w-4 h-4" />
                    </div>
                    <div>
                      <h2 className="text-base font-bold text-[#0b1f3a]">Cars & Taxis</h2>
                      <p className="text-[11px] text-slate-500">Hub transfers & vehicle rentals</p>
                    </div>
                  </div>
                  <span className={`px-2 py-0.5 text-[10px] font-mono font-semibold rounded border ${statusTone(data.modes.carsAndTaxis.status)}`}>
                    {data.modes.carsAndTaxis.status}
                  </span>
                </div>
                <p className="text-xs text-slate-600">{data.modes.carsAndTaxis.transferNote}</p>
                <ul className="space-y-1.5 text-xs text-slate-600">
                  {data.modes.carsAndTaxis.providers.map((p) => (
                    <li key={p.providerCode} className="flex items-center justify-between gap-2 border-b border-slate-100 pb-1 last:border-0">
                      <span className="font-medium text-slate-800">{p.name}</span>
                      <span className="font-mono text-[10px] text-slate-500">{p.configured ? 'Configured' : 'Needs key'}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <Link
                to={`/cars`}
                className="text-xs font-semibold text-[#1d4ed8] inline-flex items-center gap-1 hover:underline"
              >
                Open Cars & Taxis <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </article>

            {/* Official Tourism Boards Context Card */}
            <article className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div>
                  <h2 className="text-base font-bold text-[#0b1f3a]">Official Tourism Boards</h2>
                  <p className="text-[11px] text-slate-500">ICPB State Tourism Directory (VERIFIED_REFERENCE_DATA)</p>
                </div>
                <div className="space-y-2 text-xs">
                  {data.tourismContext.originBoard ? (
                    <a
                      href={data.tourismContext.originBoard.officialWebsiteUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between p-2.5 rounded-lg bg-slate-50 border border-slate-200 hover:border-[#1d4ed8] text-[#0b1f3a]"
                    >
                      <span><strong>Origin:</strong> {data.tourismContext.originBoard.boardName}</span>
                      <ExternalLink className="w-3.5 h-3.5 text-[#1d4ed8] shrink-0" />
                    </a>
                  ) : (
                    <p className="text-slate-500">Origin tourism board: outside India catalog.</p>
                  )}
                  {data.tourismContext.destinationBoard ? (
                    <a
                      href={data.tourismContext.destinationBoard.officialWebsiteUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between p-2.5 rounded-lg bg-slate-50 border border-slate-200 hover:border-[#1d4ed8] text-[#0b1f3a]"
                    >
                      <span><strong>Destination:</strong> {data.tourismContext.destinationBoard.boardName}</span>
                      <ExternalLink className="w-3.5 h-3.5 text-[#1d4ed8] shrink-0" />
                    </a>
                  ) : (
                    <p className="text-slate-500">Destination tourism board: outside India catalog.</p>
                  )}
                </div>
              </div>
              <Link
                to="/explore"
                className="text-xs font-semibold text-[#1d4ed8] inline-flex items-center gap-1 hover:underline"
              >
                Browse all 36 Boards & Attractions <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </article>
          </div>
        )}
      </div>
    </div>
  );
}
