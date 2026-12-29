import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Map as GoogleMap,
  AdvancedMarker,
  Pin,
  InfoWindow,
  useMap,
  useMapsLibrary,
  useAdvancedMarkerRef,
} from '@vis.gl/react-google-maps';
import {
  Navigation,
  MapPin,
  RotateCcw,
  RotateCw,
  Loader2,
  AlertCircle,
  ExternalLink,
  Car,
  Footprints,
  Bike,
  Train,
  Star,
  Landmark,
  Hotel,
  Utensils,
  Box,
  TrafficCone,
  Globe2,
  Compass,
} from 'lucide-react';
import { normalizeHeading } from '../../utils/trafficNotifications';
import {
  DEFAULT_MAP_CENTER,
  GOOGLE_MAPS_ATTRIBUTION_ID,
  GOOGLE_MAPS_MAP_ID,
  formatDistanceMeters,
  formatDurationMillis,
  friendlyMapsErrorMessage,
  hasGoogleMapsKey,
} from '../../lib/maps';
import {
  useNearbyPlaces,
  useResolvedStops,
  type MapPlaceCategory,
  type MapStopQueryInput,
  type ResolvedMapStop,
} from '../../hooks/usePlaceResolver';
import { InteractiveMap, type MapPinItem } from '../ui/InteractiveMap';

export type MapRouteMode = 'DRIVE' | 'WALK' | 'BICYCLE' | 'TRANSIT';

interface ComputedRouteSummary {
  index: number;
  label: string;
  distanceMeters: number;
  durationMillis: number;
  polylineEncoded?: string;
}

interface TripMateMapProps {
  title: string;
  stops: MapStopQueryInput[];
  /** Optional fallback pins for schematic map if Maps key is missing */
  fallbackPins?: MapPinItem[];
  heightClass?: string;
  selectedDay?: number | null;
  highlightId?: string | null;
  /** Enable interactive route calculation controls */
  enableRouting?: boolean;
  defaultRouteMode?: MapRouteMode;
  /** Enable nearby Google Places discovery chips (attractions / hotels / restaurants) */
  enableNearbyDiscovery?: boolean;
  /** Draw route automatically when 2+ stops exist */
  autoComputeRoute?: boolean;
  /** Start map in tilted 3D vector camera mode */
  default3D?: boolean;
  /** Start with Google Maps live TrafficLayer enabled */
  defaultTraffic?: boolean;
  /** Optional controlled override for live TrafficLayer */
  trafficEnabled?: boolean;
  onTrafficLayerChange?: (enabled: boolean) => void;
  /** Show 2D/3D toggle and rotate controls */
  enable3DToggle?: boolean;
  /** Show Live Traffic layer toggle */
  enableTrafficToggle?: boolean;
  /** Show link to open free 3D Globe Explorer */
  showGlobeLink?: boolean;
  /** Optional externally triggered directions request (computed via browser Routes JS SDK) */
  externalRouteRequest?: {
    id: number;
    origin: string;
    destination: google.maps.LatLngLiteral;
    travelMode: 'DRIVE' | 'WALK' | 'BICYCLE' | 'TWO_WHEELER' | 'TRANSIT';
  } | null;
  onExternalRouteResult?: (result: {
    id: number;
    ok: boolean;
    distanceMeters?: number;
    durationMillis?: number;
    error?: string;
  }) => void;
  onMarkerSelect?: (stop: ResolvedMapStop) => void;
}

const CATEGORY_COLORS: Record<
  MapPlaceCategory,
  { bg: string; border: string; glyph: string; label: string }
> = {
  destination: { bg: '#FF4FA3', border: '#BE185D', glyph: '#ffffff', label: 'Destination' },
  hotel: { bg: '#FFC857', border: '#B45309', glyph: '#1F2937', label: 'Hotel' },
  attraction: { bg: '#EC6BA8', border: '#9D174D', glyph: '#ffffff', label: 'Attraction' },
  restaurant: { bg: '#F07858', border: '#9A3412', glyph: '#ffffff', label: 'Restaurant' },
  airport: { bg: '#65B9B0', border: '#0F766E', glyph: '#0F172A', label: 'Airport' },
  itinerary: { bg: '#00D6C9', border: '#087E8B', glyph: '#0F172A', label: 'Itinerary Stop' },
};

const MODE_OPTIONS: Array<{
  mode: MapRouteMode;
  label: string;
  sdkMode: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { mode: 'DRIVE', label: 'Drive', sdkMode: 'DRIVING', icon: Car },
  { mode: 'WALK', label: 'Walk', sdkMode: 'WALKING', icon: Footprints },
  { mode: 'BICYCLE', label: 'Cycle', sdkMode: 'BICYCLING', icon: Bike },
  { mode: 'TRANSIT', label: 'Transit', sdkMode: 'TRANSIT', icon: Train },
];

const NEARBY_FILTERS: Array<{
  id: 'tourist_attraction' | 'hotel' | 'restaurant';
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'tourist_attraction', label: 'Attractions', icon: Landmark },
  { id: 'hotel', label: 'Hotels', icon: Hotel },
  { id: 'restaurant', label: 'Restaurants', icon: Utensils },
];

function StopMarker({
  stop,
  orderIndex,
  isHighlighted,
  isOpen,
  onSelect,
  onClose,
}: {
  stop: ResolvedMapStop;
  orderIndex: number | null;
  isHighlighted: boolean;
  isOpen: boolean;
  onSelect: () => void;
  onClose: () => void;
}) {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const palette = CATEGORY_COLORS[stop.category] || CATEGORY_COLORS.attraction;

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={stop.position}
        title={stop.label}
        zIndex={isHighlighted || isOpen ? 50 : 10}
        onClick={onSelect}
      >
        <Pin
          background={isHighlighted ? '#dc2626' : palette.bg}
          borderColor={isHighlighted ? '#991b1b' : palette.border}
          glyphColor={palette.glyph}
          glyphText={orderIndex !== null ? String(orderIndex + 1) : undefined}
          scale={isHighlighted || isOpen ? 1.2 : 1.0}
        />
      </AdvancedMarker>
      {isOpen && marker && (
        <InfoWindow anchor={marker} maxWidth={260} onCloseClick={onClose}>
          <div className="p-0.5 space-y-1.5 text-slate-800">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-semibold uppercase tracking-wide text-[#1d4ed8]">
                {stop.day ? `Day ${stop.day} · ` : ''}
                {palette.label}
              </span>
              {typeof stop.rating === 'number' && (
                <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-slate-700">
                  <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                  {stop.rating.toFixed(1)}
                </span>
              )}
            </div>
            <p className="text-sm font-bold text-[#0b1f3a] leading-snug">{stop.label}</p>
            {stop.sublabel && <p className="text-xs text-slate-600">{stop.sublabel}</p>}
            {stop.address && <p className="text-[11px] text-slate-500 leading-snug">{stop.address}</p>}
            {stop.costLabel && (
              <p className="text-xs font-mono font-semibold text-[#0b1f3a]">{stop.costLabel}</p>
            )}
            {stop.googleMapsUri && (
              <a
                href={stop.googleMapsUri}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#1d4ed8] hover:underline pt-0.5"
              >
                Open in Google Maps <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
        </InfoWindow>
      )}
    </>
  );
}

function BoundsController({
  positions,
  resetSignal,
}: {
  positions: google.maps.LatLngLiteral[];
  resetSignal: number;
}) {
  const map = useMap();
  const coreLib = useMapsLibrary('core');
  const posKey = positions.map((p) => `${p.lat.toFixed(4)},${p.lng.toFixed(4)}`).join('|');

  useEffect(() => {
    if (!map || !coreLib || !posKey) return;
    const pts = posKey.split('|').map((pair) => {
      const [lat, lng] = pair.split(',').map(Number);
      return { lat, lng };
    });
    if (pts.length === 1) {
      map.panTo(pts[0]);
      map.setZoom(14);
      return;
    }
    const bounds = new coreLib.LatLngBounds();
    pts.forEach((pt) => bounds.extend(pt));
    map.fitBounds(bounds, 56);
  }, [map, coreLib, posKey, resetSignal]);

  return null;
}

function TrafficLayerController({ enabled }: { enabled: boolean }) {
  const map = useMap();
  const mapsLib = useMapsLibrary('maps');

  useEffect(() => {
    if (!map || !mapsLib || !enabled) return;
    let layer: google.maps.TrafficLayer | null = null;
    try {
      const TrafficCtor = (mapsLib as unknown as { TrafficLayer?: typeof google.maps.TrafficLayer }).TrafficLayer
        ?? (typeof google !== 'undefined' ? google.maps?.TrafficLayer : undefined);
      if (!TrafficCtor) return;
      layer = new TrafficCtor();
      layer.setMap(map);
    } catch (err) {
      console.warn('TrafficLayer unavailable:', err);
    }
    return () => {
      try {
        layer?.setMap(null);
      } catch {
        // Ignore teardown error
      }
    };
  }, [map, mapsLib, enabled]);

  return null;
}

function Camera3DController({
  is3D,
  heading,
  triggerCount,
  onVectorSupportChange,
}: {
  is3D: boolean;
  heading: number;
  triggerCount: number;
  onVectorSupportChange: (supported: boolean) => void;
}) {
  const map = useMap();
  const appliedRef = useRef(0);

  useEffect(() => {
    if (!map) return;
    const check = () => {
      const rt = typeof map.getRenderingType === 'function' ? map.getRenderingType() : undefined;
      if (rt) {
        onVectorSupportChange(rt === 'VECTOR');
      }
    };
    check();
    const listener = map.addListener?.('renderingtype_changed', check);
    return () => {
      listener?.remove?.();
    };
  }, [map, onVectorSupportChange]);

  useEffect(() => {
    if (!map || triggerCount === 0 || appliedRef.current === triggerCount) return;
    appliedRef.current = triggerCount;
    const rt = typeof map.getRenderingType === 'function' ? map.getRenderingType() : undefined;
    if (rt && rt !== 'VECTOR') {
      onVectorSupportChange(false);
      return;
    }
    const targetTilt = is3D ? 55 : 0;
    const targetHeading = is3D ? normalizeHeading(heading) : 0;
    try {
      if (typeof map.moveCamera === 'function') {
        const currentZoom = map.getZoom();
        map.moveCamera({
          tilt: targetTilt,
          heading: targetHeading,
          ...(is3D && typeof currentZoom === 'number' && currentZoom < 15 ? { zoom: 15.5 } : {}),
        });
      } else {
        map.setTilt?.(targetTilt);
        map.setHeading?.(targetHeading);
      }
    } catch {
      onVectorSupportChange(false);
    }
  }, [map, is3D, heading, triggerCount, onVectorSupportChange]);

  return null;
}

function ClientDirectionsLayer({
  request,
  onResult,
}: {
  request: TripMateMapProps['externalRouteRequest'];
  onResult: TripMateMapProps['onExternalRouteResult'];
}) {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');
  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const lastIdRef = useRef<number | null>(null);
  const onResultRef = useRef(onResult);

  useEffect(() => {
    onResultRef.current = onResult;
  });

  useEffect(() => {
    const clear = () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };

    if (!request || !map || !routesLib) return;
    if (lastIdRef.current === request.id) return;
    lastIdRef.current = request.id;

    let cancelled = false;
    clear();

    const sdkMode =
      request.travelMode === 'WALK'
        ? 'WALKING'
        : request.travelMode === 'BICYCLE'
        ? 'BICYCLING'
        : request.travelMode === 'TRANSIT'
        ? 'TRANSIT'
        : 'DRIVING';

    routesLib.Route.computeRoutes({
      origin: request.origin,
      destination: request.destination,
      travelMode: sdkMode as unknown as google.maps.TravelMode,
      ...(sdkMode === 'DRIVING'
        ? { routingPreference: 'TRAFFIC_AWARE' as unknown as google.maps.routes.RoutingPreference }
        : {}),
      fields: ['path', 'distanceMeters', 'durationMillis', 'viewport'],
    })
      .then(({ routes }) => {
        if (cancelled) return;
        const first = routes?.[0];
        if (!first) {
          onResultRef.current?.({
            id: request.id,
            ok: false,
            error: `No ${request.travelMode.toLowerCase()} route found between "${request.origin}" and this destination.`,
          });
          return;
        }
        const created = first.createPolylines();
        created.forEach((poly: google.maps.Polyline) => {
          poly.setOptions({
            strokeColor: '#00D6C9',
            strokeOpacity: 0.94,
            strokeWeight: 5,
          });
          poly.setMap(map);
        });
        polylinesRef.current = created;
        if (first.viewport) {
          map.fitBounds(first.viewport, 56);
        }
        onResultRef.current?.({
          id: request.id,
          ok: true,
          distanceMeters: first.distanceMeters ?? undefined,
          durationMillis: first.durationMillis ?? undefined,
        });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        onResultRef.current?.({
          id: request.id,
          ok: false,
          error: friendlyMapsErrorMessage(err, 'route'),
        });
      });

    return () => {
      cancelled = true;
    };
  }, [map, routesLib, request]);

  useEffect(() => {
    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, []);

  return null;
}

function RouteLayer({
  stops,
  mode,
  selectedRouteIndex,
  onRoutesComputed,
  onRouteStatus,
  retryTrigger,
}: {
  stops: ResolvedMapStop[];
  mode: MapRouteMode;
  selectedRouteIndex: number;
  onRoutesComputed: (summaries: ComputedRouteSummary[]) => void;
  onRouteStatus: (status: { loading: boolean; error: string | null }) => void;
  retryTrigger: number;
}) {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');
  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const routesObjRef = useRef<google.maps.routes.Route[]>([]);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const onRoutesComputedRef = useRef(onRoutesComputed);
  const onRouteStatusRef = useRef(onRouteStatus);
  const stopsRef = useRef(stops);

  useEffect(() => {
    onRoutesComputedRef.current = onRoutesComputed;
    onRouteStatusRef.current = onRouteStatus;
    stopsRef.current = stops;
  });

  const routeKey = useMemo(() => {
    if (stops.length < 2) return '';
    return stops
      .map((s) => `${s.position.lat.toFixed(4)},${s.position.lng.toFixed(4)}`)
      .join('->')
      .concat(`::${mode}`);
  }, [stops, mode]);

  useEffect(() => {
    const clearPolylines = () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };

    if (!routeKey || !map || !routesLib) {
      clearPolylines();
      routesObjRef.current = [];
      if (!routeKey) {
        onRoutesComputedRef.current([]);
        onRouteStatusRef.current({ loading: false, error: null });
      }
      return;
    }

    const requestKey = `${routeKey}::${retryTrigger}`;
    if (lastFetchedKeyRef.current === requestKey) return;

    let cancelled = false;
    clearPolylines();
    onRouteStatusRef.current({ loading: true, error: null });

    const activeStops = stopsRef.current;
    const origin = activeStops[0].position;
    const destination = activeStops[activeStops.length - 1].position;
    const intermediates =
      mode !== 'TRANSIT' && activeStops.length > 2
        ? activeStops.slice(1, -1).map((s) => ({ location: s.position }))
        : undefined;

    const travelMode =
      mode === 'WALK'
        ? 'WALKING'
        : mode === 'BICYCLE'
        ? 'BICYCLING'
        : mode === 'TRANSIT'
        ? 'TRANSIT'
        : 'DRIVING';

    const request: google.maps.routes.ComputeRoutesRequest = {
      origin,
      destination,
      ...(intermediates?.length ? { intermediates } : {}),
      travelMode: travelMode as unknown as google.maps.TravelMode,
      ...(mode === 'DRIVE' ? { routingPreference: 'TRAFFIC_AWARE' as unknown as google.maps.routes.RoutingPreference } : {}),
      computeAlternativeRoutes: !intermediates?.length,
      fields: ['path', 'distanceMeters', 'durationMillis', 'viewport', 'legs'],
    };

    routesLib.Route.computeRoutes(request)
      .then(({ routes }) => {
        if (cancelled) return;
        lastFetchedKeyRef.current = requestKey;
        const list = routes ?? [];
        routesObjRef.current = list;
        if (list.length === 0) {
          onRoutesComputedRef.current([]);
          onRouteStatusRef.current({
            loading: false,
            error: `No continuous ${mode.toLowerCase()} route available between these stops (overseas/multi-country legs require flights or ferries).`,
          });
          return;
        }
        const summaries: ComputedRouteSummary[] = list.map((r, idx) => ({
          index: idx,
          label: idx === 0 ? 'Recommended Route' : `Alternative ${idx}`,
          distanceMeters: r.distanceMeters ?? 0,
          durationMillis: r.durationMillis ?? 0,
        }));
        onRoutesComputedRef.current(summaries);
        onRouteStatusRef.current({ loading: false, error: null });

        const chosen = list[Math.min(selectedRouteIndex, list.length - 1)] || list[0];
        const created = chosen.createPolylines();
        created.forEach((poly: google.maps.Polyline) => {
          poly.setOptions({
            strokeColor: selectedRouteIndex === 0 ? '#00D6C9' : '#FF914D',
            strokeOpacity: 0.94,
            strokeWeight: 5,
          });
          poly.setMap(map);
        });
        polylinesRef.current = created;
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        lastFetchedKeyRef.current = requestKey;
        routesObjRef.current = [];
        onRoutesComputedRef.current([]);
        onRouteStatusRef.current({
          loading: false,
          error: friendlyMapsErrorMessage(err, `${mode.toLowerCase()} route`),
        });
        console.error('Route.computeRoutes error:', err);
      });

    return () => {
      cancelled = true;
    };
  }, [map, routesLib, routeKey, mode, retryTrigger]);

  // Swap rendered polyline immediately when user clicks an alternative route
  useEffect(() => {
    if (!map || routesObjRef.current.length === 0) return;
    polylinesRef.current.forEach((p) => p.setMap(null));
    const chosen =
      routesObjRef.current[Math.min(selectedRouteIndex, routesObjRef.current.length - 1)] ||
      routesObjRef.current[0];
    const created = chosen.createPolylines();
    created.forEach((poly: google.maps.Polyline) => {
      poly.setOptions({
        strokeColor: selectedRouteIndex === 0 ? '#00D6C9' : '#FF914D',
        strokeOpacity: 0.9,
        strokeWeight: 5,
      });
      poly.setMap(map);
    });
    polylinesRef.current = created;
  }, [map, selectedRouteIndex]);

  useEffect(() => {
    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, []);

  return null;
}

export function TripMateMap({
  title,
  stops,
  fallbackPins,
  heightClass = 'h-[380px]',
  selectedDay = null,
  highlightId = null,
  enableRouting = false,
  defaultRouteMode = 'DRIVE',
  enableNearbyDiscovery = false,
  autoComputeRoute = true,
  default3D = false,
  defaultTraffic = false,
  trafficEnabled,
  onTrafficLayerChange,
  enable3DToggle = true,
  enableTrafficToggle = true,
  showGlobeLink = true,
  externalRouteRequest = null,
  onExternalRouteResult,
  onMarkerSelect,
}: TripMateMapProps) {
  const [routeMode, setRouteMode] = useState<MapRouteMode>(defaultRouteMode);
  const [routeSummaries, setRouteSummaries] = useState<ComputedRouteSummary[]>([]);
  const [selectedRouteIdx, setSelectedRouteIdx] = useState(0);
  const [routeStatus, setRouteStatus] = useState<{ loading: boolean; error: string | null }>({
    loading: false,
    error: null,
  });
  const [routeRetryCount, setRouteRetryCount] = useState(0);
  const [activeMarkerId, setActiveMarkerId] = useState<string | null>(null);
  const [resetBoundsCount, setResetBoundsCount] = useState(0);
  const [is3D, setIs3D] = useState(default3D);
  const [heading, setHeading] = useState(0);
  const [cameraTrigger, setCameraTrigger] = useState(default3D ? 1 : 0);
  const [vectorSupported, setVectorSupported] = useState<boolean>(true);
  const [internalTraffic, setInternalTraffic] = useState(defaultTraffic);
  const [nearbyType, setNearbyType] = useState<'tourist_attraction' | 'hotel' | 'restaurant' | null>(
    null
  );

  const isTrafficOn = typeof trafficEnabled === 'boolean' ? trafficEnabled : internalTraffic;

  const setTrafficState = (next: boolean) => {
    if (typeof trafficEnabled !== 'boolean') {
      setInternalTraffic(next);
    }
    onTrafficLayerChange?.(next);
  };

  useEffect(() => {
    if (default3D) {
      setIs3D(true);
      setCameraTrigger((c) => c + 1);
    }
  }, [default3D]);

  const handleToggle3D = () => {
    setIs3D((prev) => {
      const next = !prev;
      if (!next) setHeading(0);
      return next;
    });
    setCameraTrigger((c) => c + 1);
  };

  const handleRotate = (delta: number) => {
    setIs3D(true);
    setHeading((h) => normalizeHeading(h + delta));
    setCameraTrigger((c) => c + 1);
  };

  const handleResetNorth = () => {
    setHeading(0);
    setCameraTrigger((c) => c + 1);
  };

  const visibleStopQueries = useMemo(
    () => (selectedDay ? stops.filter((s) => !s.day || s.day === selectedDay) : stops),
    [stops, selectedDay]
  );

  const {
    resolvedStops,
    isLoading: stopsLoading,
    error: stopsError,
    retry: retryStops,
  } = useResolvedStops(visibleStopQueries, hasGoogleMapsKey);

  const nearbyCenter = resolvedStops[0]?.position ?? null;
  const {
    places: nearbyPlaces,
    isLoading: nearbyLoading,
    error: nearbyError,
    retry: retryNearby,
  } = useNearbyPlaces(
    nearbyCenter,
    nearbyType ? [nearbyType] : [],
    hasGoogleMapsKey && enableNearbyDiscovery && Boolean(nearbyType) && Boolean(nearbyCenter)
  );

  const allDisplayedStops = useMemo(() => {
    const existingIds = new Set(resolvedStops.map((s) => s.placeId).filter(Boolean));
    const extras = nearbyPlaces.filter((np) => !np.placeId || !existingIds.has(np.placeId));
    return [...resolvedStops, ...extras];
  }, [resolvedStops, nearbyPlaces]);

  const allPositions = useMemo(
    () => allDisplayedStops.map((s) => s.position),
    [allDisplayedStops]
  );

  // If no Google Maps browser key is configured, show honest notice + existing schematic map fallback
  if (!hasGoogleMapsKey) {
    return (
      <div className="space-y-2">
        <div className="px-3.5 py-2 rounded-xl border border-amber-200 bg-amber-50 text-xs text-amber-900 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>
            Google Maps API key (`VITE_GOOGLE_MAPS_API_KEY`) is not configured in this environment.
            Showing schematic preview below.
          </span>
        </div>
        {fallbackPins && (
          <InteractiveMap
            title={title}
            pins={fallbackPins}
            heightClass={heightClass}
            selectedDay={selectedDay}
          />
        )}
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
      {/* Header Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-white border-b border-slate-200">
        <div className="flex items-center gap-2 min-w-0">
          <Navigation className="w-4 h-4 text-[#1d4ed8] shrink-0" />
          <span className="text-sm font-semibold text-[#0b1f3a] truncate">{title}</span>
          <span className="text-[11px] text-slate-500 hidden sm:inline whitespace-nowrap">
            · Google Maps Platform
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {stopsLoading && (
            <span className="inline-flex items-center gap-1 text-xs text-slate-500 mr-1">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#1d4ed8]" /> Locating
            </span>
          )}
          {enableTrafficToggle && (
            <button
              type="button"
              onClick={() => setTrafficState(!isTrafficOn)}
              aria-pressed={isTrafficOn}
              aria-label={isTrafficOn ? 'Hide live traffic layer' : 'Show live traffic layer'}
              data-testid="map-traffic-toggle"
              className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-md border transition-colors cursor-pointer ${
                isTrafficOn
                  ? 'bg-amber-600 text-white border-amber-600 hover:bg-amber-700'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <TrafficCone className="w-3 h-3" /> Traffic
            </button>
          )}
          {enable3DToggle && (
            <button
              type="button"
              onClick={handleToggle3D}
              aria-pressed={is3D}
              aria-label={is3D ? 'Switch map to 2D view' : 'Switch map to 3D tilted view'}
              data-testid="map-3d-toggle"
              className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-md border transition-colors cursor-pointer ${
                is3D
                  ? 'bg-[#1d4ed8] text-white border-[#1d4ed8] hover:bg-[#1e40af]'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <Box className="w-3 h-3" /> {is3D ? '3D On' : '3D'}
            </button>
          )}
          {showGlobeLink && (
            <Link
              to="/globe"
              aria-label="Open free 3D Globe Explorer"
              className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#1d4ed8] bg-[#eff6ff] hover:bg-blue-100 rounded-md border border-blue-200 transition-colors"
            >
              <Globe2 className="w-3 h-3" /> 3D Globe
            </Link>
          )}
          <button
            type="button"
            onClick={() => setResetBoundsCount((c) => c + 1)}
            aria-label="Reset map view"
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-md cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" /> Fit All
          </button>
        </div>
      </div>

      {/* Routing & Nearby Controls */}
      {(enableRouting || enableNearbyDiscovery) && (
        <div className="px-4 py-2 bg-[#f7f9fc] border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          {enableRouting && (
            <div className="flex flex-wrap items-center gap-1">
              {MODE_OPTIONS.map(({ mode, label, icon: Icon }) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => {
                    setRouteMode(mode);
                    setSelectedRouteIdx(0);
                  }}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    routeMode === mode
                      ? 'bg-[#0b1f3a] text-white'
                      : 'bg-white border border-slate-200 text-slate-600 hover:text-[#0b1f3a]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" /> {label}
                </button>
              ))}
            </div>
          )}

          {enableNearbyDiscovery && (
            <div className="flex flex-wrap items-center gap-1">
              <span className="text-[11px] text-slate-500 mr-1">Nearby:</span>
              {NEARBY_FILTERS.map(({ id, label, icon: Icon }) => {
                const active = nearbyType === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setNearbyType(active ? null : id)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#1d4ed8] text-white'
                        : 'bg-white border border-slate-200 text-slate-600 hover:text-[#0b1f3a]'
                    }`}
                  >
                    <Icon className="w-3 h-3" /> {label}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Route Summary / Alternative Routes */}
      {enableRouting && autoComputeRoute && (routeStatus.loading || routeSummaries.length > 0 || routeStatus.error) && (
        <div className="px-4 py-2 bg-white border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
          {routeStatus.loading && (
            <span className="inline-flex items-center gap-1.5 text-slate-600">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#1d4ed8]" />
              Calculating {routeMode.toLowerCase()} route...
            </span>
          )}
          {!routeStatus.loading && routeSummaries.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              {routeSummaries.map((rt) => (
                <button
                  key={rt.index}
                  type="button"
                  onClick={() => setSelectedRouteIdx(rt.index)}
                  className={`px-2.5 py-1 rounded-md border text-xs transition-colors cursor-pointer ${
                    selectedRouteIdx === rt.index
                      ? 'border-[#1d4ed8] bg-[#eff6ff] text-[#0b1f3a] font-semibold'
                      : 'border-slate-200 text-slate-600 hover:border-slate-300'
                  }`}
                >
                  {rt.label}: <span className="font-mono">{formatDistanceMeters(rt.distanceMeters)}</span> ·{' '}
                  <span className="font-mono">{formatDurationMillis(rt.durationMillis)}</span>
                </button>
              ))}
            </div>
          )}
          {routeStatus.error && (
            <div className="flex items-center gap-2 text-amber-800">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>{routeStatus.error}</span>
              <button
                type="button"
                onClick={() => setRouteRetryCount((c) => c + 1)}
                className="font-semibold underline cursor-pointer"
              >
                Retry
              </button>
            </div>
          )}
        </div>
      )}

      {/* Map Canvas */}
      <div className={`relative w-full ${heightClass} bg-slate-100`}>
        <GoogleMap
          mapId={GOOGLE_MAPS_MAP_ID}
          defaultCenter={DEFAULT_MAP_CENTER}
          defaultZoom={2}
          gestureHandling="greedy"
          streetViewControl={false}
          mapTypeControl={false}
          fullscreenControl
          zoomControl
          rotateControl={is3D && vectorSupported}
          internalUsageAttributionIds={[GOOGLE_MAPS_ATTRIBUTION_ID]}
          style={{ width: '100%', height: '100%' }}
        >
          <BoundsController positions={allPositions} resetSignal={resetBoundsCount} />
          <TrafficLayerController enabled={isTrafficOn} />
          <Camera3DController
            is3D={is3D}
            heading={heading}
            triggerCount={cameraTrigger}
            onVectorSupportChange={setVectorSupported}
          />
          <ClientDirectionsLayer
            request={externalRouteRequest}
            onResult={onExternalRouteResult}
          />

          {enableRouting && autoComputeRoute && resolvedStops.length >= 2 && (
            <RouteLayer
              stops={resolvedStops}
              mode={routeMode}
              selectedRouteIndex={selectedRouteIdx}
              onRoutesComputed={setRouteSummaries}
              onRouteStatus={setRouteStatus}
              retryTrigger={routeRetryCount}
            />
          )}

          {(() => {
            let itineraryNum = 0;
            return resolvedStops.map((stop) => {
              const orderIndex = stop.category === 'itinerary' ? itineraryNum++ : null;
              return (
                <StopMarker
                  key={stop.id}
                  stop={stop}
                  orderIndex={orderIndex}
                  isHighlighted={highlightId === stop.id}
                  isOpen={activeMarkerId === stop.id}
                  onSelect={() => {
                    setActiveMarkerId(stop.id);
                    onMarkerSelect?.(stop);
                  }}
                  onClose={() => setActiveMarkerId(null)}
                />
              );
            });
          })()}

          {nearbyPlaces
            .filter((np) => !resolvedStops.some((rs) => rs.placeId && rs.placeId === np.placeId))
            .map((stop) => (
              <StopMarker
                key={stop.id}
                stop={stop}
                orderIndex={null}
                isHighlighted={false}
                isOpen={activeMarkerId === stop.id}
                onSelect={() => {
                  setActiveMarkerId(stop.id);
                  onMarkerSelect?.(stop);
                }}
                onClose={() => setActiveMarkerId(null)}
              />
            ))}
        </GoogleMap>

        {stopsError && (
          <div className="absolute top-3 left-3 right-3 sm:right-auto sm:max-w-sm bg-white/95 backdrop-blur-sm border border-amber-200 rounded-xl p-3 shadow-md flex items-start justify-between gap-2 text-xs text-amber-900">
            <span className="flex items-start gap-1.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
              <span>{stopsError}</span>
            </span>
            <button
              type="button"
              onClick={retryStops}
              className="font-semibold text-[#1d4ed8] hover:underline shrink-0 cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        {nearbyError && (
          <div className="absolute bottom-3 left-3 right-3 sm:right-auto sm:max-w-sm bg-white/95 backdrop-blur-sm border border-amber-200 rounded-xl p-2.5 shadow-md flex items-center justify-between gap-2 text-xs text-amber-900">
            <span className="truncate">{nearbyError}</span>
            <button
              type="button"
              onClick={retryNearby}
              className="font-semibold text-[#1d4ed8] hover:underline shrink-0 cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        {is3D && vectorSupported && (
          <div
            className="absolute top-3 left-3 z-10 flex items-center gap-1 rounded-lg border border-slate-200 bg-white/95 p-1 shadow-md backdrop-blur-sm"
            role="group"
            aria-label="3D camera rotation controls"
          >
            <button
              type="button"
              onClick={() => handleRotate(-45)}
              aria-label="Rotate map left 45 degrees"
              className="p-1.5 rounded hover:bg-slate-100 text-slate-700 cursor-pointer"
              title="Rotate left 45°"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleResetNorth}
              aria-label="Reset compass north"
              className="inline-flex items-center gap-1 px-2 py-1 rounded hover:bg-slate-100 text-[11px] font-semibold text-[#0b1f3a] cursor-pointer tabular-nums"
              title="Reset heading to North"
            >
              <Compass className="w-3.5 h-3.5 text-[#1d4ed8]" />
              {Math.round(heading)}°
            </button>
            <button
              type="button"
              onClick={() => handleRotate(45)}
              aria-label="Rotate map right 45 degrees"
              className="p-1.5 rounded hover:bg-slate-100 text-slate-700 cursor-pointer"
              title="Rotate right 45°"
            >
              <RotateCw className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {is3D && !vectorSupported && (
          <div className="absolute top-3 left-3 right-14 sm:right-auto z-10 rounded-xl border border-blue-200 bg-white/95 px-3 py-2 text-[11px] text-slate-700 shadow-md backdrop-blur-sm flex flex-wrap items-center gap-2">
            <span>3D tilt needs WebGL Vector maps in this browser.</span>
            <Link to="/globe" className="font-semibold text-[#1d4ed8] hover:underline whitespace-nowrap">
              Open 3D Globe →
            </Link>
          </div>
        )}

        {nearbyLoading && (
          <div className="absolute bottom-3 left-3 bg-white/95 border border-slate-200 rounded-lg px-2.5 py-1.5 shadow-sm text-xs text-slate-600 flex items-center gap-1.5">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#1d4ed8]" />
            Loading nearby places...
          </div>
        )}
      </div>

      {/* Live Traffic Legend Strip when TrafficLayer is enabled */}
      {isTrafficOn && (
        <div
          role="status"
          className="px-4 py-1.5 bg-amber-50/70 border-t border-amber-200/70 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-700"
        >
          <span className="inline-flex items-center gap-1.5 font-semibold text-amber-900">
            <TrafficCone className="w-3.5 h-3.5 text-amber-600" />
            Live Google Maps Traffic Active
          </span>
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <span className="w-3 h-1.5 rounded-full bg-emerald-500 inline-block" /> Fast
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-3 h-1.5 rounded-full bg-amber-500 inline-block" /> Moderate
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-3 h-1.5 rounded-full bg-orange-600 inline-block" /> Slow
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-3 h-1.5 rounded-full bg-red-800 inline-block" /> Congested
            </span>
          </div>
        </div>
      )}

      {/* Footer legend & accuracy notice */}
      <div className="px-4 py-2 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
        <div className="flex flex-wrap items-center gap-3">
          {(['destination', 'airport', 'hotel', 'attraction', 'restaurant'] as MapPlaceCategory[]).map((cat) => (
            <span key={cat} className="inline-flex items-center gap-1">
              <span
                className="w-2.5 h-2.5 rounded-full inline-block"
                style={{ backgroundColor: CATEGORY_COLORS[cat].bg }}
              />
              {CATEGORY_COLORS[cat].label}
            </span>
          ))}
        </div>
        <span className="inline-flex items-center gap-1 text-slate-400">
          <MapPin className="w-3 h-3" /> Geographic & route guidance only (not live flights or confirmed inventory).
        </span>
      </div>
    </div>
  );
}
