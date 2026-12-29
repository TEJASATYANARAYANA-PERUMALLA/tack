import { useEffect, useRef, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import {
  MapPin,
  Search,
  Film,
  Compass,
  Navigation,
  ExternalLink,
  AlertTriangle,
  Crosshair,
  List,
  Map as MapIcon,
  Globe2,
  TrafficCone,
  RefreshCw,
  CheckCircle2,
  Bell,
} from 'lucide-react';
import { TripMateMap } from '../components/maps/TripMateMap';
import { PlacesAutocompleteInput } from '../components/maps/PlacesAutocompleteInput';
import type { MapStopQueryInput } from '../hooks/usePlaceResolver';
import { apiClient } from '../services/apiClient';
import { hasGoogleMapsKey } from '../lib/maps';
import { useApp } from '../context/AppContext';
import {
  evaluateTrafficCondition,
  parseIsoDurationSeconds,
  type TrafficEvaluation,
} from '../utils/trafficNotifications';

const POPULAR_MAP_PLACES: Array<{
  name: string;
  lat: number;
  lng: number;
  label: string;
}> = [
  { name: 'Jaipur', lat: 26.9124, lng: 75.7873, label: 'Jaipur, Rajasthan' },
  { name: 'Munnar', lat: 10.0889, lng: 77.0595, label: 'Munnar, Kerala' },
  { name: 'Araku Valley', lat: 18.3273, lng: 82.8775, label: 'Araku Valley, AP' },
  { name: 'Paris', lat: 48.8566, lng: 2.3522, label: 'Paris, France' },
  { name: 'Bali', lat: -8.3405, lng: 115.092, label: 'Bali, Indonesia' },
  { name: 'Tokyo', lat: 35.6762, lng: 139.6503, label: 'Tokyo, Japan' },
];

const RECENT_MAPS_KEY = 'tripmate_recent_map_places_v1';

export function MapsExplorerPage() {
  const { pushNotification, showToast } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQuery = searchParams.get('q')?.trim() || 'Jaipur';
  const initialTrafficOn = searchParams.get('traffic') === '1';
  const initial3DOn = searchParams.get('view') === '3d';
  const [draftQuery, setDraftQuery] = useState(initialQuery);
  const [activePlace, setActivePlace] = useState<{
    name: string;
    lat: number;
    lng: number;
    formattedAddress: string;
    placeId?: string;
  }>(() => {
    const found = POPULAR_MAP_PLACES.find((p) => p.name.toLowerCase() === initialQuery.toLowerCase());
    return found
      ? { name: found.name, lat: found.lat, lng: found.lng, formattedAddress: found.label }
      : { name: initialQuery, lat: 26.9124, lng: 75.7873, formattedAddress: initialQuery };
  });

  const [viewMode, setViewMode] = useState<'map' | 'list'>('map');
  const [trafficLayerOn, setTrafficLayerOn] = useState(initialTrafficOn);
  const [travelMode, setTravelMode] = useState<'DRIVE' | 'WALK' | 'BICYCLE' | 'TWO_WHEELER' | 'TRANSIT'>('DRIVE');
  const [routeOrigin, setRouteOrigin] = useState('');
  const [routeInfo, setRouteInfo] = useState<{
    status: string;
    message?: string;
    distanceKm?: string;
    durationMin?: string;
    cacheHit?: boolean;
  } | null>(null);
  const [trafficAlert, setTrafficAlert] = useState<TrafficEvaluation | null>(null);
  const [refreshingTraffic, setRefreshingTraffic] = useState(false);
  const [externalRouteRequest, setExternalRouteRequest] = useState<{
    id: number;
    origin: string;
    destination: { lat: number; lng: number };
    travelMode: 'DRIVE' | 'WALK' | 'BICYCLE' | 'TWO_WHEELER' | 'TRANSIT';
  } | null>(null);
  const routeSeqRef = useRef(0);
  const lastRouteOriginRef = useRef<string>('');
  const [providerStatus, setProviderStatus] = useState<{ server: string; browser: string } | null>(null);
  const [nearbyPlaces, setNearbyPlaces] = useState<Array<{ googlePlaceId: string; name: string; category: string; lat: number; lng: number; rating: number | null; address: string; googleMapsUri: string }>>([]);
  const [nearbyType, setNearbyType] = useState<'tourist_attraction' | 'hotel' | 'restaurant' | 'airport' | 'train_station'>('tourist_attraction');
  const [nearbyStatus, setNearbyStatus] = useState<string | null>(null);
  const [recent, setRecent] = useState<string[]>([]);
  const [geoNotice, setGeoNotice] = useState<string | null>(null);

  useEffect(() => {
    apiClient
      .getMapsProvidersStatus()
      .then((res) => setProviderStatus({ server: res.server, browser: res.browser }))
      .catch(() =>
        setProviderStatus({
          server: 'PROVIDER_UNAVAILABLE',
          browser: hasGoogleMapsKey ? 'CONFIGURED_NOT_TESTED' : 'MISSING_CREDENTIALS',
        })
      );
    try {
      const saved = JSON.parse(localStorage.getItem(RECENT_MAPS_KEY) ?? '[]');
      if (Array.isArray(saved)) setRecent(saved.slice(0, 6));
    } catch {
      // Ignore
    }
  }, []);

  const resolveAndFocus = async (query: string, hint?: { lat?: number; lng?: number; placeId?: string; formattedAddress?: string }) => {
    const clean = query.trim();
    if (!clean) return;
    setDraftQuery(clean);
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('q', clean);
      return next;
    }, { replace: true });

    setRecent((prev) => {
      const next = [clean, ...prev.filter((p) => p.toLowerCase() !== clean.toLowerCase())].slice(0, 6);
      try {
        localStorage.setItem(RECENT_MAPS_KEY, JSON.stringify(next));
      } catch {
        // Ignore
      }
      return next;
    });

    if (typeof hint?.lat === 'number' && typeof hint?.lng === 'number') {
      setActivePlace({
        name: clean,
        lat: hint.lat,
        lng: hint.lng,
        formattedAddress: hint.formattedAddress || clean,
        placeId: hint.placeId,
      });
      return;
    }

    try {
      const resolved = await apiClient.resolveLocation({ query: clean });
      if (resolved.location.lat !== null && resolved.location.lng !== null) {
        setActivePlace({
          name: resolved.location.name || clean,
          lat: resolved.location.lat,
          lng: resolved.location.lng,
          formattedAddress: resolved.location.formattedAddress || clean,
        });
      }
    } catch {
      // Keep current coordinates cleanly
    }
  };

  useEffect(() => {
    if (initialQuery) {
      resolveAndFocus(initialQuery);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadNearby = async (type = nearbyType) => {
    setNearbyType(type);
    setNearbyStatus('loading');
    try {
      const res = await apiClient.getNearbyAttractionsApi({
        lat: activePlace.lat,
        lng: activePlace.lng,
        type,
        destinationSlug: activePlace.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      });
      setNearbyPlaces(res.places);
      setNearbyStatus(res.status);
    } catch {
      setNearbyPlaces([]);
      setNearbyStatus('MISSING_CREDENTIALS');
    }
  };

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      setGeoNotice('Geolocation is not supported in this browser.');
      return;
    }
    setGeoNotice('Requesting location permission…');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGeoNotice(null);
        setActivePlace({
          name: 'My Current Location',
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          formattedAddress: `${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)}`,
        });
      },
      () => {
        setGeoNotice('Location permission denied. You can search any destination above.');
      }
    );
  };

  const runRouteRequest = async (originText: string, refreshTraffic = false) => {
    const cleanOrigin = originText.trim();
    if (!cleanOrigin) return;
    lastRouteOriginRef.current = cleanOrigin;
    if (refreshTraffic) {
      setRefreshingTraffic(true);
    } else {
      setRouteInfo({ status: 'loading' });
      setTrafficAlert(null);
    }
    if (providerStatus?.server === 'MISSING_CREDENTIALS' && hasGoogleMapsKey) {
      routeSeqRef.current += 1;
      setViewMode('map');
      setExternalRouteRequest({
        id: routeSeqRef.current,
        origin: cleanOrigin,
        destination: { lat: activePlace.lat, lng: activePlace.lng },
        travelMode,
      });
      return;
    }
    try {
      const res = await apiClient.computeMapRouteApi({
        origin: { address: cleanOrigin },
        destination: {
          latitude: activePlace.lat,
          longitude: activePlace.lng,
          address: activePlace.formattedAddress,
        },
        travelMode,
        refreshTraffic,
      });
      const first = res.route?.routes?.[0];
      if (first) {
        const km = typeof first.distanceMeters === 'number' ? (first.distanceMeters / 1000).toFixed(1) : undefined;
        const durSec = parseIsoDurationSeconds(first.duration);
        const staticSec = parseIsoDurationSeconds(first.staticDuration);
        const min = durSec !== null ? String(Math.round(durSec / 60)) : undefined;
        setRouteInfo({ status: res.status, distanceKm: km, durationMin: min, cacheHit: res.cacheHit });

        const evaluation = evaluateTrafficCondition({
          durationSeconds: durSec,
          staticDurationSeconds: staticSec,
          speedReadingIntervals: first.travelAdvisory?.speedReadingIntervals,
          warnings: first.warnings,
          routeLabel: `${cleanOrigin} → ${activePlace.name}`,
        });
        setTrafficAlert(evaluation);

        if (evaluation.shouldNotify) {
          pushNotification({
            type: 'traffic',
            title: evaluation.title,
            message: evaluation.message,
            dedupeKey: `traffic-${cleanOrigin.toLowerCase()}-${activePlace.name.toLowerCase()}-${travelMode}`,
          });
          showToast(evaluation.message, evaluation.level === 'heavy' ? 'error' : 'info');
        } else if (refreshTraffic && evaluation.hasLiveData) {
          showToast(evaluation.message, 'success');
        }
        setRefreshingTraffic(false);
      } else {
        setRouteInfo({ status: res.status, message: res.message || 'No route returned.' });
        setTrafficAlert(null);
        setRefreshingTraffic(false);
      }
    } catch {
      // Fallback cleanly to active browser Google Maps JS Routes SDK when server key is absent
      if (hasGoogleMapsKey) {
        routeSeqRef.current += 1;
        setViewMode('map');
        setExternalRouteRequest({
          id: routeSeqRef.current,
          origin: cleanOrigin,
          destination: { lat: activePlace.lat, lng: activePlace.lng },
          travelMode,
        });
        return;
      }
      setRouteInfo({
        status: 'MISSING_CREDENTIALS',
        message: 'Google Maps credentials are not configured in this environment.',
      });
      setTrafficAlert(null);
      setRefreshingTraffic(false);
    }
  };

  const handleExternalRouteResult = (result: {
    id: number;
    ok: boolean;
    distanceMeters?: number;
    durationMillis?: number;
    error?: string;
  }) => {
    setRefreshingTraffic(false);
    if (!result.ok) {
      setRouteInfo({ status: 'NO_ROUTE', message: result.error || 'Could not compute route.' });
      setTrafficAlert(null);
      return;
    }
    const km = typeof result.distanceMeters === 'number' ? (result.distanceMeters / 1000).toFixed(1) : undefined;
    const min = typeof result.durationMillis === 'number' ? String(Math.round(result.durationMillis / 60000)) : undefined;
    setRouteInfo({ status: 'CONNECTED_AND_TESTED', distanceKm: km, durationMin: min });
    setTrafficAlert({
      level: 'unknown',
      delaySeconds: null,
      delayMinutes: 0,
      delayPct: 0,
      title: 'Traffic-Aware Route Ready',
      message:
        travelMode === 'DRIVE'
          ? trafficLayerOn
            ? 'Route plotted with traffic-aware ETA. Live Traffic colors are active along the path.'
            : 'Route plotted with traffic-aware ETA. Turn on Live Traffic to view congestion colors along the path.'
          : 'Route plotted on the map.',
      shouldNotify: false,
      hasLiveData: false,
      intervalsSummary: { normal: 0, slow: 0, trafficJam: 0 },
      warnings: [],
    });
    if (travelMode === 'DRIVE' && !trafficLayerOn) {
      setTrafficLayerOn(true);
    }
    pushNotification({
      type: 'traffic',
      title: `Route ready: ${activePlace.name}`,
      message: `${km ? `${km} km` : 'Distance calculated'}${min ? ` · Est. ${min} mins` : ''} via Google Maps Routes.`,
      dedupeKey: `route-${lastRouteOriginRef.current.toLowerCase()}-${activePlace.name.toLowerCase()}-${travelMode}`,
    });
    showToast('Route computed and drawn on map with live traffic.', 'success');
  };

  const handleComputeRoute = async (e: React.FormEvent) => {
    e.preventDefault();
    await runRouteRequest(routeOrigin, false);
  };

  const mapStops: MapStopQueryInput[] = [
    {
      id: 'active-dest',
      query: activePlace.formattedAddress,
      label: activePlace.name,
      category: 'destination',
      sublabel: `${activePlace.lat.toFixed(4)}, ${activePlace.lng.toFixed(4)}`,
      fallbackPosition: { lat: activePlace.lat, lng: activePlace.lng },
    },
    ...nearbyPlaces.map((np) => ({
      id: np.googlePlaceId,
      query: `${np.name}, ${activePlace.name}`,
      label: np.name,
      category:
        np.category === 'hotel'
          ? ('hotel' as const)
          : np.category === 'restaurant'
            ? ('restaurant' as const)
            : np.category === 'airport'
              ? ('airport' as const)
              : ('attraction' as const),
      sublabel: np.address,
      fallbackPosition: { lat: np.lat, lng: np.lng },
    })),
  ];

  const fallbackPins = mapStops.map((s, idx) => ({
    id: s.id,
    label: s.label,
    sublabel: s.sublabel || '',
    x: idx === 0 ? 50 : 20 + ((idx * 23) % 60),
    y: idx === 0 ? 48 : 22 + ((idx * 19) % 55),
  }));

  const openInGoogleMapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    `${activePlace.name} ${activePlace.lat},${activePlace.lng}`
  )}`;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 flex items-center gap-2">
            <MapPin className="w-7 h-7 text-indigo-600" />
            Global Interactive Maps Explorer
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-1">
            Search any Indian city, village, or international destination. Explore nearby attractions, hotels, restaurants, transport hubs, and directions.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const next = !trafficLayerOn;
              setTrafficLayerOn(next);
              showToast(
                next ? 'Live traffic layer enabled on map.' : 'Live traffic layer hidden.',
                'info'
              );
            }}
            aria-pressed={trafficLayerOn}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
              trafficLayerOn
                ? 'bg-amber-600 text-white border-amber-600 hover:bg-amber-700'
                : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
            }`}
          >
            <TrafficCone className="w-4 h-4" />
            {trafficLayerOn ? 'Live Traffic On' : 'Live Traffic'}
          </button>
          <Link
            to="/globe"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 text-white hover:bg-slate-800 text-xs font-semibold"
          >
            <Globe2 className="w-4 h-4" /> Open 3D Globe
          </Link>
          <Link
            to={`/videos?q=${encodeURIComponent(activePlace.name)}`}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-50 text-indigo-700 hover:bg-indigo-100 text-xs font-semibold border border-indigo-200"
          >
            <Film className="w-4 h-4" /> Destination Videos
          </Link>
          <Link
            to={`/planner?destination=${encodeURIComponent(activePlace.name)}`}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 text-white hover:bg-indigo-700 text-xs font-semibold"
          >
            <Compass className="w-4 h-4" /> Build Itinerary
          </Link>
        </div>
      </div>

      {providerStatus && providerStatus.browser === 'MISSING_CREDENTIALS' && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-950">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">Google Maps Browser Key Missing</p>
            <p>
              Configure <code className="bg-white px-1 rounded border border-amber-200">VITE_GOOGLE_MAPS_API_KEY</code> for interactive Google Maps, or explore the free 3D Globe.
            </p>
          </div>
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <form
            className="flex-1 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              resolveAndFocus(draftQuery);
            }}
          >
            <div className="flex-1">
              <PlacesAutocompleteInput
                value={draftQuery}
                onChange={setDraftQuery}
                onPlaceSelect={(place) =>
                  resolveAndFocus(place.name || place.formattedAddress, {
                    lat: place.location?.lat,
                    lng: place.location?.lng,
                    placeId: place.placeId,
                    formattedAddress: place.formattedAddress,
                  })
                }
                placeholder="Search any city, town, village, airport, or landmark worldwide..."
                className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 inline-flex items-center gap-1.5"
            >
              <Search className="w-3.5 h-3.5" /> Locate
            </button>
          </form>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleUseMyLocation}
              className="px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5"
            >
              <Crosshair className="w-3.5 h-3.5 text-indigo-600" /> My Location
            </button>
            <div className="inline-flex rounded-xl border border-slate-200 overflow-hidden bg-slate-50">
              <button
                type="button"
                onClick={() => setViewMode('map')}
                className={`px-3 py-2 text-xs font-semibold inline-flex items-center gap-1 ${viewMode === 'map' ? 'bg-indigo-600 text-white' : 'text-slate-600'}`}
              >
                <MapIcon className="w-3.5 h-3.5" /> Map
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`px-3 py-2 text-xs font-semibold inline-flex items-center gap-1 ${viewMode === 'list' ? 'bg-indigo-600 text-white' : 'text-slate-600'}`}
              >
                <List className="w-3.5 h-3.5" /> List
              </button>
            </div>
          </div>
        </div>

        {geoNotice && <p className="text-[11px] text-amber-700">{geoNotice}</p>}

        <div className="flex flex-wrap items-center gap-2">
          {POPULAR_MAP_PLACES.map((p) => (
            <button
              key={p.name}
              type="button"
              onClick={() => resolveAndFocus(p.name, { lat: p.lat, lng: p.lng, formattedAddress: p.label })}
              className={`text-xs px-2.5 py-1 rounded-full border transition-colors ${
                activePlace.name.toLowerCase() === p.name.toLowerCase()
                  ? 'bg-indigo-600 text-white border-indigo-600'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-indigo-300'
              }`}
            >
              {p.name}
            </button>
          ))}
          {recent.length > 0 && (
            <span className="text-[11px] text-slate-400 ml-2">
              Recent: {recent.slice(0, 4).join(' · ')}
            </span>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: 'tourist_attraction', label: 'Attractions' },
              { id: 'hotel', label: 'Hotels' },
              { id: 'restaurant', label: 'Restaurants' },
              { id: 'airport', label: 'Airports' },
              { id: 'train_station', label: 'Rail Stations' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => loadNearby(t.id)}
              className={`text-xs font-medium px-3 py-1.5 rounded-lg border transition-colors ${
                nearbyType === t.id && nearbyStatus !== null
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              Nearby {t.label}
            </button>
          ))}
        </div>

        <a
          href={openInGoogleMapsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-700 hover:underline"
        >
          Open in Google Maps <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>

      {nearbyStatus && nearbyStatus !== 'loading' && nearbyStatus !== 'CONNECTED_AND_TESTED' && (
        <div className="text-xs rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-slate-700">
          Nearby search status: <strong>{nearbyStatus}</strong>. Live nearby place discovery requires <code>GOOGLE_MAPS_SERVER_KEY</code>.
        </div>
      )}

      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          {viewMode === 'map' ? (
            <TripMateMap
              title={activePlace.formattedAddress}
              stops={mapStops}
              fallbackPins={fallbackPins}
              heightClass="h-[460px]"
              enableRouting
              enableNearbyDiscovery
              enable3DToggle
              enableTrafficToggle
              default3D={initial3DOn}
              trafficEnabled={trafficLayerOn}
              onTrafficLayerChange={setTrafficLayerOn}
              showGlobeLink={false}
              autoComputeRoute={false}
              externalRouteRequest={externalRouteRequest}
              onExternalRouteResult={handleExternalRouteResult}
            />
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100">
              {mapStops.map((m) => (
                <div key={m.id} className="p-4 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold text-slate-900">{m.label}</p>
                    <p className="text-xs text-slate-500">{m.sublabel || m.query}</p>
                  </div>
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(m.query)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-semibold text-indigo-600 hover:underline inline-flex items-center gap-1"
                  >
                    Maps <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4 h-fit">
          <div className="space-y-1">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <Navigation className="w-4 h-4 text-indigo-600" /> Directions to {activePlace.name}
            </h2>
            <p className="text-[11px] text-slate-500">
              {activePlace.lat.toFixed(4)}° N, {activePlace.lng.toFixed(4)}° E
            </p>
          </div>

          <form onSubmit={handleComputeRoute} className="space-y-3">
            <div>
              <label className="text-[11px] font-semibold text-slate-600 block mb-1">Starting Point</label>
              <input
                type="text"
                value={routeOrigin}
                onChange={(e) => setRouteOrigin(e.target.value)}
                placeholder="e.g., Bengaluru Airport, Delhi Station..."
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
              />
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              {(['DRIVE', 'TWO_WHEELER', 'TRANSIT', 'WALK', 'BICYCLE'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setTravelMode(m)}
                  className={`text-[10px] font-semibold py-1.5 rounded-lg border ${
                    travelMode === m
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-slate-50 text-slate-600 border-slate-200'
                  }`}
                >
                  {m.replace('_', ' ')}
                </button>
              ))}
            </div>

            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition-colors"
            >
              Compute Route
            </button>
          </form>

          {routeInfo && routeInfo.status !== 'loading' && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <p className="font-semibold text-slate-800">
                  {routeInfo.status === 'CONNECTED_AND_TESTED' ? 'Route Computed' : `Status: ${routeInfo.status}`}
                </p>
                {routeInfo.distanceKm && (
                  <button
                    type="button"
                    disabled={refreshingTraffic}
                    onClick={() => void runRouteRequest(lastRouteOriginRef.current || routeOrigin, true)}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-700 hover:underline disabled:opacity-50 cursor-pointer"
                  >
                    <RefreshCw className={`w-3 h-3 ${refreshingTraffic ? 'animate-spin' : ''}`} />
                    Refresh Traffic
                  </button>
                )}
              </div>
              {routeInfo.distanceKm && (
                <p className="text-slate-700">
                  Distance: <strong>{routeInfo.distanceKm} km</strong>
                  {routeInfo.durationMin ? ` · Est. ${routeInfo.durationMin} mins` : ''}
                </p>
              )}
              {routeInfo.message && <p className="text-slate-600">{routeInfo.message}</p>}
            </div>
          )}

          {trafficAlert && (
            <div
              role="status"
              data-testid="traffic-notification-card"
              className={`rounded-xl border p-3 text-xs space-y-1.5 ${
                trafficAlert.level === 'heavy'
                  ? 'border-red-200 bg-red-50 text-red-950'
                  : trafficAlert.level === 'moderate'
                  ? 'border-amber-200 bg-amber-50 text-amber-950'
                  : trafficAlert.level === 'light'
                  ? 'border-sky-200 bg-sky-50 text-sky-950'
                  : trafficAlert.level === 'clear'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
                  : 'border-slate-200 bg-slate-50 text-slate-700'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <p className="font-semibold flex items-center gap-1.5">
                  {trafficAlert.level === 'clear' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  ) : trafficAlert.level === 'unknown' ? (
                    <TrafficCone className="w-4 h-4 text-slate-500 shrink-0" />
                  ) : (
                    <AlertTriangle
                      className={`w-4 h-4 shrink-0 ${
                        trafficAlert.level === 'heavy'
                          ? 'text-red-600'
                          : trafficAlert.level === 'moderate'
                          ? 'text-amber-600'
                          : 'text-sky-600'
                      }`}
                    />
                  )}
                  {trafficAlert.title}
                </p>
                {trafficAlert.shouldNotify && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide opacity-80 shrink-0">
                    <Bell className="w-3 h-3" /> Alert sent
                  </span>
                )}
              </div>
              <p className="leading-relaxed">{trafficAlert.message}</p>
              {!trafficLayerOn && (
                <button
                  type="button"
                  onClick={() => setTrafficLayerOn(true)}
                  className="inline-flex items-center gap-1 font-semibold underline cursor-pointer pt-0.5"
                >
                  <TrafficCone className="w-3 h-3" /> Show Live Traffic layer on map
                </button>
              )}
            </div>
          )}

          <a
            href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
              `${activePlace.lat},${activePlace.lng}`
            )}${routeOrigin.trim() ? `&origin=${encodeURIComponent(routeOrigin.trim())}` : ''}`}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Open Turn-by-Turn in Google Maps <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>
    </div>
  );
}
