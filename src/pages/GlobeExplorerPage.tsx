import React, { Component, Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bot,
  Briefcase,
  ChevronRight,
  Compass,
  Globe2,
  Loader2,
  MapPin,
  Route,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { BackButton } from '../components/layout/BackButton';
import { GlobeControlPanel } from '../components/globe/GlobeControlPanel';
import { GlobeInfoPanel } from '../components/globe/GlobeInfoPanel';
import { MapSettingsPanel } from '../components/globe/MapSettingsPanel';
import { RouteOverviewPanel } from '../components/globe/RouteOverviewPanel';
import { MapAssistantSheet } from '../components/globe/MapAssistantSheet';
import { Phase3ExplorerDrawer } from '../components/globe/Phase3ExplorerDrawer';
import type {
  BuildingCoverageStats,
  SelectedBuildingPayload,
  TripMateGlobe3DHandle,
} from '../components/globe/TripMateGlobe3D';
import {
  FEATURED_3D_CITIES,
  STRAIGHT_LINE_DISCLAIMER,
  findNearbyPlaces,
  formatDistanceKm,
  isValidCoord,
  type GlobeDimensionMode,
  type GlobePlace,
  type GlobeViewMode,
} from '../utils/globeExplorer';
import {
  getLocalGlobeCatalog,
  resolveTripStopsToGlobePlaces,
  searchLocalGlobePlaces,
} from '../utils/globeCatalog';
import {
  DEFAULT_MAP_3D_PREFERENCES,
  DEFAULT_MAP_VISUAL_OPTIONS,
  GUEST_MAP_PREFS_STORAGE_KEY,
  MAP_VISUAL_PREFS_STORAGE_KEY,
  isCategoryVisibleInLayers,
  mergeMap3DPreferences,
  mergeMapVisualOptions,
  savedPlaceToGlobePlace,
  type ComputedRouteDTO,
  type Map3DPreferences,
  type MapAssistantAction,
  type MapTravelMode,
  type MapVisualOptions,
  type PublicMapConfigDTO,
  type SavedMapPlaceDTO,
} from '../utils/map3dTypes';
import { globe3dApi } from '../services/globe3dApi';

const LazyTripMateGlobe3D = lazy(() =>
  import('../components/globe/TripMateGlobe3D').then((m) => ({ default: m.TripMateGlobe3D }))
);

class GlobeErrorBoundary extends Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || 'Unable to initialize 3D map.' };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="w-full h-full bg-slate-950 text-slate-100 flex items-center justify-center p-6">
          <div className="max-w-md rounded-2xl bg-slate-900 border border-slate-800 p-6 text-center">
            <Globe2 className="w-8 h-8 text-amber-400 mx-auto mb-3" />
            <h2 className="text-base font-semibold text-white">3D Explorer unavailable</h2>
            <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">{this.state.message}</p>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: '' })}
              className="mt-4 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-medium text-white cursor-pointer"
            >
              Try Again
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export function GlobeExplorerPage() {
  const { user, savedTrips, favoriteIds, toggleFavorite, showToast } = useApp();
  const rootRef = useRef<HTMLDivElement>(null);
  const globeRef = useRef<TripMateGlobe3DHandle>(null);

  const [config, setConfig] = useState<PublicMapConfigDTO | null>(null);
  const [prefs, setPrefs] = useState<Map3DPreferences>(DEFAULT_MAP_3D_PREFERENCES);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [viewMode, setViewMode] = useState<GlobeViewMode>('globe');
  const [bearing, setBearing] = useState(0);
  const [isFlying, setIsFlying] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [locatingUser, setLocatingUser] = useState(false);
  const [forceFallback, setForceFallback] = useState(false);

  const [selectedPlace, setSelectedPlace] = useState<GlobePlace | null>(null);
  const [selectedBuilding, setSelectedBuilding] = useState<SelectedBuildingPayload | null>(null);
  const [activeDestination, setActiveDestination] = useState<GlobePlace | null>(FEATURED_3D_CITIES[0]);
  const [buildingStats, setBuildingStats] = useState<BuildingCoverageStats | null>(null);

  const [activeDrawer, setActiveDrawer] = useState<'trips' | 'nearby' | 'routes' | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [phase3Open, setPhase3Open] = useState(false);

  const [activeTripId, setActiveTripId] = useState<string | null>(null);
  const [itineraryStops, setItineraryStops] = useState<GlobePlace[]>([]);
  const [unmatchedTripStops, setUnmatchedTripStops] = useState(0);
  const [nearbyRadiusKm, setNearbyRadiusKm] = useState(25);
  const [userLocationMarker, setUserLocationMarker] = useState<GlobePlace | null>(null);
  const [savedMapPlaces, setSavedMapPlaces] = useState<SavedMapPlaceDTO[]>([]);

  // Routing state
  const [routeOrigin, setRouteOrigin] = useState<GlobePlace | null>(FEATURED_3D_CITIES[0]);
  const [routeDest, setRouteDest] = useState<GlobePlace | null>(null);
  const [routeMode, setRouteMode] = useState<MapTravelMode>('driving');
  const [routeLoading, setRouteLoading] = useState(false);
  const [computedRoutes, setComputedRoutes] = useState<ComputedRouteDTO[]>([]);
  const [selectedRouteId, setSelectedRouteId] = useState<string | null>(null);
  const [routeWarning, setRouteWarning] = useState<string | null>(null);
  const [routeIsPublicDemo, setRouteIsPublicDemo] = useState(true);

  // Unified search state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [remoteResults, setRemoteResults] = useState<GlobePlace[]>([]);
  const [searchingRemote, setSearchingRemote] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  const isDark = prefs.styleId === 'dark';
  const catalog = useMemo(() => getLocalGlobeCatalog(), []);
  const activeRoute = useMemo(
    () => computedRoutes.find((r) => r.routeId === selectedRouteId) ?? computedRoutes[0] ?? null,
    [computedRoutes, selectedRouteId]
  );

  // Load public zero-cost provider config once
  useEffect(() => {
    let active = true;
    globe3dApi
      .getConfig()
      .then((cfg) => {
        if (active) {
          setConfig(cfg);
          setRouteIsPublicDemo(cfg.routing.isPublicDemo);
        }
      })
      .catch(() => {
        // Defaults work offline/without server config call
      });
    return () => {
      active = false;
    };
  }, []);

  // Load isolated preferences (Cloud SQL for signed-in user; dedicated guest key otherwise)
  useEffect(() => {
    let cancelled = false;
    let storedVisual: MapVisualOptions = { ...DEFAULT_MAP_VISUAL_OPTIONS };
    try {
      const rawVisual = localStorage.getItem(MAP_VISUAL_PREFS_STORAGE_KEY);
      if (rawVisual) {
        storedVisual = mergeMapVisualOptions(JSON.parse(rawVisual) as Partial<MapVisualOptions>);
      }
    } catch {
      // Ignore storage access errors
    }

    if (user) {
      globe3dApi
        .getPreferences()
        .then((res) => {
          if (!cancelled) {
            setPrefs(mergeMap3DPreferences({ ...res.preferences, visual: storedVisual }));
          }
        })
        .catch(() => {
          if (!cancelled) {
            setPrefs((prev) => ({ ...prev, visual: storedVisual }));
          }
        });
      globe3dApi
        .getSavedPlaces()
        .then((res) => {
          if (!cancelled) setSavedMapPlaces(res.places);
        })
        .catch(() => {
          if (!cancelled) setSavedMapPlaces([]);
        });
    } else {
      setSavedMapPlaces([]);
      try {
        const raw = localStorage.getItem(GUEST_MAP_PREFS_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<Map3DPreferences>;
          setPrefs(
            mergeMap3DPreferences({
              ...parsed,
              visual: parsed.visual ?? storedVisual,
            })
          );
        } else {
          setPrefs({ ...DEFAULT_MAP_3D_PREFERENCES, visual: storedVisual });
        }
      } catch {
        setPrefs({ ...DEFAULT_MAP_3D_PREFERENCES, visual: storedVisual });
      }
    }
    return () => {
      cancelled = true;
    };
  }, [user]);

  const persistPreferences = useCallback(
    (next: Map3DPreferences, patch: Partial<Map3DPreferences>) => {
      const { visual: _visualIgnored, ...apiPatch } = patch;
      void _visualIgnored;
      if (next.visual) {
        try {
          localStorage.setItem(MAP_VISUAL_PREFS_STORAGE_KEY, JSON.stringify(next.visual));
        } catch {
          // Ignore storage quota errors
        }
      }
      if (user) {
        if (Object.keys(apiPatch).length === 0) return;
        setSavingPrefs(true);
        globe3dApi
          .savePreferences(apiPatch)
          .catch(() => {
            // Leave optimistic UI active; notify subtly
          })
          .finally(() => setSavingPrefs(false));
      } else {
        try {
          localStorage.setItem(GUEST_MAP_PREFS_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // Ignore storage quota errors
        }
      }
    },
    [user]
  );

  const updatePrefs = useCallback(
    (patch: Partial<Map3DPreferences>) => {
      setPrefs((prev) => {
        const next = mergeMap3DPreferences({
          ...prev,
          ...patch,
          layers: patch.layers ? { ...prev.layers, ...patch.layers } : prev.layers,
          accessibility: patch.accessibility
            ? { ...prev.accessibility, ...patch.accessibility }
            : prev.accessibility,
          visual: patch.visual
            ? { ...(prev.visual ?? DEFAULT_MAP_VISUAL_OPTIONS), ...patch.visual }
            : prev.visual,
        });
        persistPreferences(next, patch);
        return next;
      });
    },
    [persistPreferences]
  );

  const handleVisualChange = useCallback(
    (patch: Partial<MapVisualOptions>) => {
      setPrefs((prev) => {
        const visual = mergeMapVisualOptions({
          ...(prev.visual ?? DEFAULT_MAP_VISUAL_OPTIONS),
          ...patch,
        });
        const next = { ...prev, visual };
        persistPreferences(next, { visual });
        return next;
      });
    },
    [persistPreferences]
  );

  const handleLayerToggle = useCallback(
    (key: keyof Map3DPreferences['layers'], value: boolean) => {
      setPrefs((prev) => {
        const layers = { ...prev.layers, [key]: value };
        const next = { ...prev, layers };
        persistPreferences(next, { layers });
        return next;
      });
    },
    [persistPreferences]
  );

  const handleAccessibilityToggle = useCallback(
    (key: keyof Map3DPreferences['accessibility'], value: boolean) => {
      setPrefs((prev) => {
        const accessibility = { ...prev.accessibility, [key]: value };
        const next = { ...prev, accessibility };
        persistPreferences(next, { accessibility });
        return next;
      });
    },
    [persistPreferences]
  );

  const handleResetDefaults = useCallback(() => {
    setPrefs(DEFAULT_MAP_3D_PREFERENCES);
    persistPreferences(DEFAULT_MAP_3D_PREFERENCES, DEFAULT_MAP_3D_PREFERENCES);
    showToast('3D Map settings reset to defaults.', 'info');
  }, [persistPreferences, showToast]);

  // ?mode=2d-fallback support
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('mode') === '2d-fallback') {
      setForceFallback(true);
    }
  }, []);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Keyboard shortcuts (respects accessibility toggle & ignores input typing)
  useEffect(() => {
    if (!prefs.accessibility.keyboardShortcuts) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inField =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (e.key === 'Escape') {
        setSearchOpen(false);
        setSettingsOpen(false);
        setAssistantOpen(false);
        setActiveDrawer(null);
        return;
      }
      if (inField || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'g' || e.key === 'G') {
        globeRef.current?.flyToGlobe();
      } else if (e.key === '2') {
        updatePrefs({ dimensionMode: '2d' });
      } else if (e.key === '3') {
        updatePrefs({ dimensionMode: '3d' });
      } else if (e.key === '+' || e.key === '=') {
        globeRef.current?.zoomIn();
      } else if (e.key === '-') {
        globeRef.current?.zoomOut();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [prefs.accessibility.keyboardShortcuts, updatePrefs]);

  const localResults = useMemo(() => searchLocalGlobePlaces(searchQuery, 8), [searchQuery]);

  // Unified backend search (local catalog + cached Open-Meteo free geocoding)
  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 2) {
      setRemoteResults([]);
      setSearchError(null);
      setSearchingRemote(false);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setSearchingRemote(true);
      setSearchError(null);
      try {
        const res = await globe3dApi.searchDestinations(q, 10, controller.signal);
        setRemoteResults(res.results.filter((r) => isValidCoord(r.lat, r.lng)));
        if (res.warning) setSearchError(res.warning);
      } catch (err) {
        if ((err as Error)?.name !== 'AbortError') {
          setRemoteResults([]);
          setSearchError('Live geocoding is unavailable right now. Showing local catalog matches.');
        }
      } finally {
        setSearchingRemote(false);
      }
    }, 300);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [searchQuery]);

  const combinedSearchResults = useMemo(() => {
    const seen = new Set<string>();
    const out: GlobePlace[] = [];
    for (const p of [...localResults, ...remoteResults]) {
      const key = `${p.name.toLowerCase()}|${p.lat.toFixed(2)}|${p.lng.toFixed(2)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(p);
    }
    return out.slice(0, 12);
  }, [localResults, remoteResults]);

  const markers = useMemo(() => {
    const base: GlobePlace[] = [...FEATURED_3D_CITIES];
    if (prefs.layers.savedPlaces && savedMapPlaces.length > 0) {
      for (const sp of savedMapPlaces) {
        const gp = savedPlaceToGlobePlace(sp);
        if (!base.some((b) => b.id === gp.id)) base.push(gp);
      }
    }
    if (selectedPlace && !base.some((b) => b.id === selectedPlace.id)) {
      base.push(selectedPlace);
    }
    if (userLocationMarker) {
      base.push(userLocationMarker);
    }
    if (activeDestination && viewMode === 'city') {
      const nearby = findNearbyPlaces(activeDestination, catalog, 25, 24);
      for (const n of nearby) {
        if (!isCategoryVisibleInLayers(n.place.category, prefs.layers)) continue;
        if (!base.some((b) => b.id === n.place.id)) base.push(n.place);
      }
    }
    return base;
  }, [
    selectedPlace,
    userLocationMarker,
    activeDestination,
    viewMode,
    catalog,
    prefs.layers,
    savedMapPlaces,
  ]);

  const nearbyList = useMemo(() => {
    const center = selectedPlace ?? activeDestination;
    if (!center) return [];
    return findNearbyPlaces(center, catalog, nearbyRadiusKm, 25).filter((n) =>
      isCategoryVisibleInLayers(n.place.category, prefs.layers)
    );
  }, [selectedPlace, activeDestination, catalog, nearbyRadiusKm, prefs.layers]);

  const handleFlyToPlace = useCallback(
    (place: GlobePlace, dim?: GlobeDimensionMode) => {
      if (!isValidCoord(place.lat, place.lng)) {
        showToast('Invalid coordinates for this destination.', 'error');
        return;
      }
      setActiveDestination(place);
      setSelectedPlace(place);
      setSelectedBuilding(null);
      setSearchOpen(false);
      if (prefs.followSelected) {
        globeRef.current?.flyToPlace(place, dim ?? prefs.dimensionMode);
      }
      if (user && searchQuery.trim().length >= 2) {
        void globe3dApi.recordRecentSearch(searchQuery.trim(), place).catch(() => {});
      }
    },
    [prefs.dimensionMode, prefs.followSelected, searchQuery, showToast, user]
  );

  const handleReturnToGlobe = useCallback(() => {
    setSelectedBuilding(null);
    globeRef.current?.flyToGlobe();
  }, []);

  const handleComputeRoute = useCallback(
    async (
      originOverride?: GlobePlace,
      destOverride?: GlobePlace,
      modeOverride?: MapTravelMode
    ) => {
      const origin = originOverride ?? routeOrigin;
      const dest = destOverride ?? routeDest;
      const mode = modeOverride ?? routeMode;
      if (!origin || !dest) return;
      setRouteLoading(true);
      setRouteWarning(null);
      try {
        const res = await globe3dApi.computeRoute({
          originLat: origin.lat,
          originLng: origin.lng,
          destLat: dest.lat,
          destLng: dest.lng,
          originName: origin.name,
          destName: dest.name,
          mode,
          alternatives: true,
        });
        setComputedRoutes(res.routes);
        setSelectedRouteId(res.routes[0]?.routeId ?? null);
        setRouteIsPublicDemo(res.isPublicDemo);
        if (res.warning) setRouteWarning(res.warning);
        const coords = res.routes[0]?.geometry?.coordinates ?? [];
        if (coords.length >= 2) globeRef.current?.fitCoordinates(coords);
      } catch (err) {
        setRouteWarning(err instanceof Error ? err.message : 'Unable to calculate route.');
      } finally {
        setRouteLoading(false);
      }
    },
    [routeDest, routeMode, routeOrigin]
  );

  const handleSelectTrip = useCallback(
    async (tripId: string) => {
      const trip = savedTrips.find((t) => t.id === tripId);
      if (!trip) return;
      const { stops, unmatchedCount } = resolveTripStopsToGlobePlaces(trip);
      setActiveTripId(tripId);
      setItineraryStops(stops);
      setUnmatchedTripStops(unmatchedCount);
      if (stops.length > 0) {
        setSelectedPlace(stops[0]);
        setActiveDestination(stops[0]);
        setSelectedBuilding(null);
        globeRef.current?.flyToPlace(stops[0], prefs.dimensionMode);
        showToast(
          `Showing ${stops.length} verified stop${stops.length === 1 ? '' : 's'} for "${trip.title}".`,
          'info'
        );
        if (user && stops.length >= 2) {
          try {
            const routed = await globe3dApi.getTripRoute(tripId, routeMode);
            if (routed.routes.length > 0) {
              setComputedRoutes(routed.routes);
              setSelectedRouteId(routed.routes[0].routeId);
              if (routed.warning) setRouteWarning(routed.warning);
            }
          } catch {
            // Straight-line stop order still renders cleanly
          }
        }
      } else {
        showToast('No stops in this trip matched verified coordinates yet.', 'info');
      }
    },
    [savedTrips, prefs.dimensionMode, routeMode, showToast, user]
  );

  const handleClearTrip = useCallback(() => {
    setActiveTripId(null);
    setItineraryStops([]);
    setUnmatchedTripStops(0);
    setComputedRoutes([]);
    setSelectedRouteId(null);
  }, []);

  const handleToggleSavePlace = useCallback(
    async (place: GlobePlace) => {
      toggleFavorite(place.id, place.name);
      if (!user) return;
      const existing = savedMapPlaces.find((sp) => sp.placeKey === place.id);
      try {
        if (existing) {
          await globe3dApi.deleteSavedPlace(existing.id);
          setSavedMapPlaces((prev) => prev.filter((p) => p.id !== existing.id));
        } else {
          const res = await globe3dApi.saveMapPlace(place);
          setSavedMapPlaces((prev) => [res.place, ...prev.filter((p) => p.placeKey !== place.id)]);
        }
      } catch {
        // Favorite state remains usable
      }
    },
    [savedMapPlaces, toggleFavorite, user]
  );

  const handleExecuteAssistantAction = useCallback(
    (action: MapAssistantAction) => {
      switch (action.type) {
        case 'set_view_globe':
          handleReturnToGlobe();
          break;
        case 'set_view_city':
          if (typeof action.lat === 'number' && typeof action.lng === 'number' && action.name) {
            handleFlyToPlace(
              {
                id: `ai-${action.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
                name: action.name,
                category: 'city',
                lat: action.lat,
                lng: action.lng,
                sourceName: 'YatraSaathi Verified RAG',
                defaultZoom: 15.2,
                defaultPitch: 56,
              },
              action.dimension ?? prefs.dimensionMode
            );
          }
          break;
        case 'select_place':
        case 'highlight_marker':
          if (typeof action.lat === 'number' && typeof action.lng === 'number' && action.name) {
            handleFlyToPlace({
              id: action.placeId ?? `ai-${action.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
              name: action.name,
              category: 'attraction',
              lat: action.lat,
              lng: action.lng,
              sourceName: 'YatraSaathi Verified RAG',
              defaultZoom: 15.8,
              defaultPitch: 58,
            });
          }
          break;
        case 'show_nearby':
          if (typeof action.lat === 'number' && typeof action.lng === 'number') {
            if (typeof action.radiusKm === 'number') setNearbyRadiusKm(action.radiusKm);
            setActiveDestination({
              id: 'ai-nearby-center',
              name: activeDestination?.name ?? 'Selected area',
              category: 'city',
              lat: action.lat,
              lng: action.lng,
              sourceName: 'YatraSaathi Verified RAG',
            });
            setActiveDrawer('nearby');
          }
          break;
        case 'fit_route':
          if (
            typeof action.originLat === 'number' &&
            typeof action.originLng === 'number' &&
            typeof action.destLat === 'number' &&
            typeof action.destLng === 'number'
          ) {
            const orig: GlobePlace = {
              id: 'ai-route-origin',
              name: action.originName ?? 'Origin',
              category: 'city',
              lat: action.originLat,
              lng: action.originLng,
              sourceName: 'YatraSaathi Verified RAG',
            };
            const dst: GlobePlace = {
              id: 'ai-route-dest',
              name: action.destName ?? 'Destination',
              category: 'city',
              lat: action.destLat,
              lng: action.destLng,
              sourceName: 'YatraSaathi Verified RAG',
            };
            setRouteOrigin(orig);
            setRouteDest(dst);
            if (action.mode) setRouteMode(action.mode);
            setActiveDrawer('routes');
            void handleComputeRoute(orig, dst, action.mode ?? routeMode);
          }
          break;
        case 'show_itinerary':
          if (action.tripId) {
            setActiveDrawer('trips');
            void handleSelectTrip(action.tripId);
          }
          break;
        case 'search_destination':
          if (action.query) {
            setSearchQuery(action.query);
            setSearchOpen(true);
          }
          break;
        default:
          break;
      }
    },
    [
      activeDestination?.name,
      handleComputeRoute,
      handleFlyToPlace,
      handleReturnToGlobe,
      handleSelectTrip,
      prefs.dimensionMode,
      routeMode,
    ]
  );

  const handleToggleFullscreen = useCallback(async () => {
    const el = rootRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (el.requestFullscreen) {
        await el.requestFullscreen();
      }
    } catch {
      showToast('Fullscreen is not supported in this browser view.', 'info');
    }
  }, [showToast]);

  const handleRequestLocation = useCallback(() => {
    if (!navigator.geolocation) {
      showToast('Geolocation is not supported by your browser.', 'error');
      return;
    }
    setLocatingUser(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocatingUser(false);
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        if (!isValidCoord(lat, lng)) {
          showToast('Received invalid GPS coordinates.', 'error');
          return;
        }
        const loc: GlobePlace = {
          id: 'user-gps-location',
          name: 'Your Current Location',
          subtitle: 'Browser GPS (private)',
          category: 'user_location',
          lat,
          lng,
          description:
            'Centered from your browser after explicit permission. Never stored or background-tracked.',
          sourceName: 'Device Geolocation',
          defaultZoom: 14.5,
          defaultPitch: 52,
        };
        setUserLocationMarker(loc);
        handleFlyToPlace(loc, prefs.dimensionMode);
      },
      (err) => {
        setLocatingUser(false);
        showToast(
          err.code === err.PERMISSION_DENIED
            ? 'Location permission was denied. You can search any city instead.'
            : 'Unable to determine your location right now.',
          'info'
        );
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 }
    );
  }, [prefs.dimensionMode, handleFlyToPlace, showToast]);

  const surface = isDark
    ? prefs.accessibility.highContrast
      ? 'bg-black border-white text-white'
      : 'bg-slate-900/92 border-slate-700/80 text-slate-100'
    : prefs.accessibility.highContrast
    ? 'bg-white border-slate-950 text-black'
    : 'bg-white/95 border-slate-200/90 text-slate-900';
  const muted = isDark ? 'text-slate-400' : 'text-slate-500';
  const btnSizeClass = prefs.accessibility.largerControls ? 'px-3.5 py-2 text-xs' : 'px-3 py-1.5 text-xs';

  const isSelectedSaved = Boolean(
    selectedPlace &&
      (favoriteIds.includes(selectedPlace.id) ||
        savedMapPlaces.some((sp) => sp.placeKey === selectedPlace.id))
  );

  return (
    <div
      ref={rootRef}
      className={`relative w-full h-[calc(100vh-4rem)] min-h-[560px] overflow-hidden select-none ${
        isDark ? 'bg-[#070A16]' : 'bg-[#0D2630]'
      }`}
    >
      <GlobeErrorBoundary>
        <Suspense
          fallback={
            <div className="w-full h-full flex flex-col items-center justify-center bg-[#0D2630] text-white gap-3">
              <Loader2 className="w-7 h-7 animate-spin text-[#00D6C9]" />
              <p className="text-sm font-medium">Loading Free 3D Globe Explorer...</p>
            </div>
          }
        >
          <LazyTripMateGlobe3D
            ref={globeRef}
            styleId={prefs.styleId}
            viewMode={viewMode}
            dimensionMode={prefs.dimensionMode}
            terrainEnabled={prefs.terrainEnabled}
            terrainExaggeration={prefs.visual?.terrainExaggeration ?? DEFAULT_MAP_VISUAL_OPTIONS.terrainExaggeration}
            terrainTileUrl={config?.terrain.tileUrlTemplate ?? null}
            atmosphereEnabled={prefs.visual?.atmosphereEnabled ?? DEFAULT_MAP_VISUAL_OPTIONS.atmosphereEnabled}
            solarLightingEnabled={prefs.visual?.solarLightingEnabled ?? DEFAULT_MAP_VISUAL_OPTIONS.solarLightingEnabled}
            performanceMode={prefs.visual?.performanceMode ?? DEFAULT_MAP_VISUAL_OPTIONS.performanceMode}
            buildingsEnabled={prefs.buildingsEnabled}
            roadsEnabled={prefs.roadsEnabled}
            landmarksEnabled={prefs.landmarksEnabled}
            markersEnabled={prefs.markersEnabled}
            labelDensity={prefs.labelDensity}
            reducedMotionOverride={prefs.accessibility.reducedMotion}
            showRouteLines={prefs.layers.routes}
            markers={markers}
            itineraryStops={prefs.layers.itinerary ? itineraryStops : []}
            activeRoute={activeRoute}
            alternativeRoutes={computedRoutes.filter((r) => r.routeId !== activeRoute?.routeId)}
            selectedPlaceId={selectedPlace?.id ?? null}
            activeDestination={activeDestination}
            forceFallback={forceFallback}
            onSelectPlace={(p) => {
              setSelectedPlace(p);
              setSelectedBuilding(null);
            }}
            onSelectBuilding={(b) => {
              setSelectedBuilding(b);
              setSelectedPlace(null);
            }}
            onViewModeChange={setViewMode}
            onFlightChange={setIsFlying}
            onBearingChange={setBearing}
            onStatsChange={setBuildingStats}
          />
        </Suspense>
      </GlobeErrorBoundary>

      {/* Top-Left Floating Search + Title + Action Bar */}
      {!forceFallback && (
        <div className="absolute top-3 left-3 sm:top-4 sm:left-4 z-20 flex flex-col gap-2 w-[calc(100%-4.75rem)] max-w-md pointer-events-none">
          <div className={`pointer-events-auto rounded-2xl border shadow-xl backdrop-blur-md p-2 flex items-center gap-2 ${surface}`}>
            <BackButton variant="inline" isDark={isDark} />
            <div className="w-8 h-8 rounded-xl bg-[#1d4ed8] text-white flex items-center justify-center shrink-0">
              <Globe2 className="w-4 h-4" />
            </div>
            <div className="relative flex-1 min-w-0">
              <Search className={`w-4 h-4 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none ${muted}`} />
              <input
                type="search"
                value={searchQuery}
                onFocus={() => setSearchOpen(true)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchOpen(true);
                }}
                aria-label="Search cities, countries, temples, or landmarks"
                placeholder="Search city, temple, landmark..."
                className={`w-full bg-transparent pl-8 pr-6 py-1.5 text-sm outline-none ${
                  isDark ? 'text-white placeholder:text-slate-400' : 'text-slate-900 placeholder:text-slate-500'
                }`}
              />
              {searchQuery && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => {
                    setSearchQuery('');
                    setRemoteResults([]);
                  }}
                  className={`p-1 rounded absolute right-0 top-1/2 -translate-y-1/2 cursor-pointer ${muted}`}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {searchOpen && (
            <div
              role="listbox"
              aria-label="Search results"
              className={`pointer-events-auto rounded-2xl border shadow-2xl backdrop-blur-md overflow-hidden max-h-72 overflow-y-auto ${surface}`}
            >
              <div className={`px-3.5 py-2 border-b flex items-center justify-between text-[11px] ${isDark ? 'border-slate-800' : 'border-slate-100'} ${muted}`}>
                <span>
                  {searchingRemote ? 'Searching Open-Meteo...' : 'Verified Catalog & Open-Meteo'}
                </span>
                <button
                  type="button"
                  onClick={() => setSearchOpen(false)}
                  className="font-medium hover:underline cursor-pointer"
                >
                  Close
                </button>
              </div>
              {searchError && (
                <p className="px-3.5 py-2 text-[11px] text-amber-600 dark:text-amber-400 border-b border-slate-200/50">
                  {searchError}
                </p>
              )}
              {combinedSearchResults.length === 0 ? (
                <p className={`px-3.5 py-4 text-xs ${muted}`}>
                  No matching places found for “{searchQuery}”.
                </p>
              ) : (
                <ul>
                  {combinedSearchResults.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => handleFlyToPlace(item, prefs.dimensionMode)}
                        className={`w-full text-left px-3.5 py-2.5 flex items-center gap-2.5 transition-colors cursor-pointer ${
                          isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-50'
                        }`}
                      >
                        <MapPin className="w-4 h-4 text-blue-500 shrink-0" />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold truncate">{item.name}</p>
                          <p className={`text-[11px] truncate ${muted}`}>
                            {item.subtitle || item.sourceName}
                          </p>
                        </div>
                        <ChevronRight className={`w-3.5 h-3.5 shrink-0 ${muted}`} />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* Secondary Action Bar: My Trips / Nearby / Routes / AI Assistant */}
          <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setActiveDrawer((d) => (d === 'trips' ? null : 'trips'))}
              className={`inline-flex items-center gap-1.5 rounded-lg border font-medium shadow-sm backdrop-blur-md transition-colors cursor-pointer whitespace-nowrap ${btnSizeClass} ${
                activeDrawer === 'trips'
                  ? 'bg-[#1d4ed8] border-[#1d4ed8] text-white'
                  : `${surface} ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-50'}`
              }`}
            >
              <Briefcase className="w-3.5 h-3.5" />
              My Trips
            </button>
            <button
              type="button"
              onClick={() => setActiveDrawer((d) => (d === 'nearby' ? null : 'nearby'))}
              className={`inline-flex items-center gap-1.5 rounded-lg border font-medium shadow-sm backdrop-blur-md transition-colors cursor-pointer whitespace-nowrap ${btnSizeClass} ${
                activeDrawer === 'nearby'
                  ? 'bg-[#1d4ed8] border-[#1d4ed8] text-white'
                  : `${surface} ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-50'}`
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              Nearby
            </button>
            <button
              type="button"
              onClick={() => setActiveDrawer((d) => (d === 'routes' ? null : 'routes'))}
              className={`inline-flex items-center gap-1.5 rounded-lg border font-medium shadow-sm backdrop-blur-md transition-colors cursor-pointer whitespace-nowrap ${btnSizeClass} ${
                activeDrawer === 'routes'
                  ? 'bg-[#1d4ed8] border-[#1d4ed8] text-white'
                  : `${surface} ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-50'}`
              }`}
            >
              <Route className="w-3.5 h-3.5" />
              Routes
            </button>
            <button
              type="button"
              onClick={() => setAssistantOpen((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-lg border font-medium shadow-sm backdrop-blur-md transition-colors cursor-pointer whitespace-nowrap ${btnSizeClass} ${
                assistantOpen
                  ? 'bg-[#1d4ed8] border-[#1d4ed8] text-white'
                  : `${surface} ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-50'}`
              }`}
            >
              <Bot className="w-3.5 h-3.5" />
              Assistant
            </button>
            {isFlying && (
              <button
                type="button"
                onClick={() => globeRef.current?.cancelFlight()}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900/90 text-white border border-slate-700 text-xs font-medium shadow-sm cursor-pointer whitespace-nowrap"
              >
                <X className="w-3.5 h-3.5" />
                Cancel Flight
              </button>
            )}
          </div>

          {itineraryStops.length >= 2 && (
            <div
              role="status"
              className={`pointer-events-auto rounded-xl border px-3 py-2 text-[11px] shadow-md backdrop-blur-md flex items-start justify-between gap-2 ${
                isDark
                  ? 'bg-blue-950/90 border-blue-800 text-blue-100'
                  : 'bg-blue-50/95 border-blue-200 text-blue-950'
              }`}
            >
              <span>
                {activeRoute?.isRoadRouted
                  ? 'Showing verified road-routed trip geometry via free OSRM.'
                  : STRAIGHT_LINE_DISCLAIMER}
              </span>
              <button
                type="button"
                onClick={handleClearTrip}
                className="font-semibold underline shrink-0 cursor-pointer"
              >
                Clear
              </button>
            </div>
          )}
        </div>
      )}

      {/* Side Drawers: Trips & Nearby */}
      {!forceFallback && (activeDrawer === 'trips' || activeDrawer === 'nearby') && (
        <aside
          aria-label={activeDrawer === 'trips' ? 'My saved trips' : 'Nearby places'}
          className={`absolute left-3 sm:left-4 top-36 sm:top-32 z-20 w-[calc(100%-4.75rem)] max-w-sm max-h-[55vh] rounded-2xl border shadow-2xl backdrop-blur-md flex flex-col overflow-hidden ${surface}`}
        >
          <div className={`px-4 py-3 border-b flex items-center justify-between ${isDark ? 'border-slate-800' : 'border-slate-100'}`}>
            <h2 className="text-sm font-semibold">
              {activeDrawer === 'trips' ? 'My Saved Trips' : 'Nearby Verified Places'}
            </h2>
            <button
              type="button"
              onClick={() => setActiveDrawer(null)}
              aria-label="Close drawer"
              className="p-1 rounded-lg hover:bg-slate-500/10 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-3 space-y-2">
            {activeDrawer === 'trips' ? (
              !user ? (
                <div className="p-3 text-center space-y-2">
                  <p className={`text-xs leading-relaxed ${muted}`}>
                    Sign in to view your private saved trips and itinerary stops on the 3D globe.
                  </p>
                  <Link
                    to="/login"
                    className="inline-flex items-center justify-center px-3.5 py-2 rounded-lg bg-[#1d4ed8] text-white text-xs font-medium hover:bg-[#1e40af]"
                  >
                    Sign In
                  </Link>
                </div>
              ) : savedTrips.length === 0 ? (
                <div className="p-3 text-center space-y-2">
                  <p className={`text-xs leading-relaxed ${muted}`}>
                    You have no saved trips yet. Plan a trip to visualize its stops here.
                  </p>
                  <Link
                    to="/planner"
                    className="inline-flex items-center gap-1.5 justify-center px-3.5 py-2 rounded-lg bg-[#1d4ed8] text-white text-xs font-medium hover:bg-[#1e40af]"
                  >
                    <Compass className="w-3.5 h-3.5" />
                    Open Trip Planner
                  </Link>
                </div>
              ) : (
                <>
                  {savedTrips.map((trip) => (
                    <button
                      key={trip.id}
                      type="button"
                      onClick={() => void handleSelectTrip(trip.id)}
                      className={`w-full text-left rounded-xl border px-3 py-2.5 transition-colors cursor-pointer ${
                        activeTripId === trip.id
                          ? 'border-blue-500 bg-blue-500/10'
                          : isDark
                          ? 'border-slate-800 hover:bg-slate-800'
                          : 'border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <p className="text-xs font-semibold truncate">{trip.title}</p>
                      <p className={`text-[11px] mt-0.5 truncate ${muted}`}>
                        {trip.origin} → {trip.destinationName} · {trip.days} days
                      </p>
                    </button>
                  ))}
                  {unmatchedTripStops > 0 && activeTripId && (
                    <p className={`text-[11px] px-1 pt-1 ${muted}`}>
                      {unmatchedTripStops} stop{unmatchedTripStops === 1 ? '' : 's'} skipped because exact coordinates were not found in the local catalog.
                    </p>
                  )}
                </>
              )
            ) : (
              <>
                <div className="flex items-center justify-between px-1 pb-1">
                  <span className={`text-[11px] ${muted}`}>
                    Around {selectedPlace?.name ?? activeDestination?.name ?? 'Earth'}
                  </span>
                  <select
                    aria-label="Nearby search radius"
                    value={nearbyRadiusKm}
                    onChange={(e) => setNearbyRadiusKm(Number(e.target.value))}
                    className={`text-[11px] rounded-md border px-2 py-1 outline-none ${
                      isDark
                        ? 'bg-slate-800 border-slate-700 text-slate-100'
                        : 'bg-white border-slate-200 text-slate-800'
                    }`}
                  >
                    <option value={10}>10 km</option>
                    <option value={25}>25 km</option>
                    <option value={50}>50 km</option>
                    <option value={150}>150 km</option>
                  </select>
                </div>
                {nearbyList.length === 0 ? (
                  <p className={`text-xs px-1 py-3 ${muted}`}>
                    No verified local catalog entries within {nearbyRadiusKm} km matching active layers.
                  </p>
                ) : (
                  nearbyList.map(({ place, distanceKm }) => (
                    <button
                      key={place.id}
                      type="button"
                      onClick={() => {
                        handleFlyToPlace(place, prefs.dimensionMode);
                        setActiveDrawer(null);
                      }}
                      className={`w-full text-left rounded-xl border px-3 py-2 flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                        isDark
                          ? 'border-slate-800 hover:bg-slate-800'
                          : 'border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold truncate">{place.name}</p>
                        <p className={`text-[11px] truncate capitalize ${muted}`}>
                          {place.category.replace('_', ' ')}
                        </p>
                      </div>
                      <span className={`text-[11px] font-mono tabular-nums shrink-0 ${muted}`}>
                        {formatDistanceKm(distanceKm)}
                      </span>
                    </button>
                  ))
                )}
              </>
            )}
          </div>
        </aside>
      )}

      {/* Free Road Route Overview Panel */}
      {!forceFallback && (
        <RouteOverviewPanel
          open={activeDrawer === 'routes'}
          isDark={isDark}
          origin={routeOrigin}
          destination={routeDest}
          mode={routeMode}
          loading={routeLoading}
          routes={computedRoutes}
          selectedRouteId={selectedRouteId}
          warning={routeWarning}
          isPublicDemo={routeIsPublicDemo}
          onClose={() => setActiveDrawer(null)}
          onSwap={() => {
            setRouteOrigin(routeDest);
            setRouteDest(routeOrigin);
          }}
          onModeChange={(m) => {
            setRouteMode(m);
            if (routeOrigin && routeDest && computedRoutes.length > 0) {
              void handleComputeRoute(routeOrigin, routeDest, m);
            }
          }}
          onCompute={() => void handleComputeRoute()}
          onSelectRoute={(rt) => {
            setSelectedRouteId(rt.routeId);
            if (rt.geometry.coordinates.length >= 2) {
              globeRef.current?.fitCoordinates(rt.geometry.coordinates);
            }
          }}
          onClearRoute={() => {
            setComputedRoutes([]);
            setSelectedRouteId(null);
            setRouteWarning(null);
          }}
        />
      )}

      {/* Grounded RAG + Gemini Map Assistant */}
      {!forceFallback && (
        <MapAssistantSheet
          open={assistantOpen}
          isDark={isDark}
          activeCenter={
            selectedPlace
              ? { lat: selectedPlace.lat, lng: selectedPlace.lng, name: selectedPlace.name }
              : activeDestination
              ? { lat: activeDestination.lat, lng: activeDestination.lng, name: activeDestination.name }
              : null
          }
          onClose={() => setAssistantOpen(false)}
          onExecuteAction={handleExecuteAssistantAction}
        />
      )}

      {/* Map Settings & Layers Panel */}
      {!forceFallback && (
        <MapSettingsPanel
          open={settingsOpen}
          isDark={isDark}
          isAuthenticated={Boolean(user)}
          prefs={prefs}
          config={config}
          saving={savingPrefs}
          onClose={() => setSettingsOpen(false)}
          onChange={updatePrefs}
          onVisualChange={handleVisualChange}
          onLayerChange={handleLayerToggle}
          onAccessibilityChange={handleAccessibilityToggle}
          onResetDefaults={handleResetDefaults}
        />
      )}

      {/* Right Floating Control Panel */}
      {!forceFallback && (
        <GlobeControlPanel
          styleId={prefs.styleId}
          viewMode={viewMode}
          dimensionMode={prefs.dimensionMode}
          bearing={bearing}
          isFullscreen={isFullscreen}
          locatingUser={locatingUser}
          settingsOpen={settingsOpen}
          largerControls={prefs.accessibility.largerControls}
          satelliteAvailable={config?.satellite.available ?? false}
          onStyleChange={(id) => updatePrefs({ styleId: id })}
          onGlobeView={handleReturnToGlobe}
          onCityView={() => {
            const target = selectedPlace ?? activeDestination ?? FEATURED_3D_CITIES[0];
            handleFlyToPlace(target, prefs.dimensionMode);
          }}
          onToggleDimension={(mode) => {
            updatePrefs({ dimensionMode: mode });
            if (viewMode === 'city' && activeDestination) {
              globeRef.current?.flyToPlace(activeDestination, mode);
            }
          }}
          onZoomIn={() => globeRef.current?.zoomIn()}
          onZoomOut={() => globeRef.current?.zoomOut()}
          onResetNorth={() => globeRef.current?.resetNorth()}
          onResetCamera={() => globeRef.current?.resetCamera()}
          onToggleFullscreen={() => void handleToggleFullscreen()}
          onRequestLocation={handleRequestLocation}
          onToggleSettings={() => setSettingsOpen((v) => !v)}
        />
      )}

      {/* Info Panel for Selected Place or Building */}
      {!forceFallback && !assistantOpen && (
        <GlobeInfoPanel
          place={selectedPlace}
          building={selectedBuilding}
          isDark={isDark}
          isSaved={isSelectedSaved}
          onClose={() => {
            setSelectedPlace(null);
            setSelectedBuilding(null);
          }}
          onExplore3D={(p) => handleFlyToPlace(p, '3d')}
          onFindNearby={(p) => {
            setSelectedPlace(p);
            setActiveDestination(p);
            setActiveDrawer('nearby');
          }}
          onToggleSave={(p) => void handleToggleSavePlace(p)}
          onSetRouteOrigin={(p) => {
            if (!routeOrigin || routeDest) {
              setRouteOrigin(p);
              setRouteDest(null);
              showToast(`Origin set to ${p.name}. Pick a destination to route.`, 'info');
            } else {
              setRouteDest(p);
              setActiveDrawer('routes');
              void handleComputeRoute(routeOrigin, p, routeMode);
            }
            setActiveDrawer('routes');
          }}
        />
      )}

      {/* Bottom-Left Featured City Switcher + Honest Stack Metadata */}
      <div className="absolute bottom-11 sm:bottom-3 left-3 right-3 sm:right-auto z-20 flex flex-col gap-1.5 pointer-events-none">
        <div
          className={`pointer-events-auto flex items-center gap-1.5 overflow-x-auto max-w-[calc(100vw-1.5rem)] sm:max-w-xl rounded-xl border p-1 shadow-lg backdrop-blur-md ${surface}`}
          role="group"
          aria-label="Featured 3D cities"
        >
          {FEATURED_3D_CITIES.map((city) => {
            const active = activeDestination?.id === city.id && viewMode === 'city';
            return (
              <button
                key={city.id}
                type="button"
                onClick={() => handleFlyToPlace(city, prefs.dimensionMode)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#1d4ed8] text-white'
                    : isDark
                    ? 'text-slate-200 hover:bg-slate-800'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                {city.name}
              </button>
            );
          })}
        </div>

        <div
          data-testid="globe-meta-strip"
          data-city={activeDestination?.name ?? ''}
          data-visible-buildings={buildingStats?.totalVisibleBuildings ?? 0}
          data-measured-buildings={buildingStats?.withMeasuredHeight ?? 0}
          className={`pointer-events-auto hidden sm:inline-flex self-start items-center gap-2 rounded-lg border px-2.5 py-1 text-[11px] shadow-sm backdrop-blur-md ${
            isDark
              ? 'bg-slate-900/85 border-slate-700/80 text-slate-200'
              : 'bg-white/90 border-slate-200/90 text-slate-700'
          }`}
        >
          <span>Free Stack: MapLibre GL JS · OpenFreeMap · OpenStreetMap</span>
          {viewMode === 'city' && buildingStats && buildingStats.totalVisibleBuildings > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums font-medium">
                {buildingStats.totalVisibleBuildings} footprints ({buildingStats.measuredPct}% with OSM height)
              </span>
            </>
          )}
          <span aria-hidden="true">·</span>
          <button
            type="button"
            onClick={() => setForceFallback((v) => !v)}
            className={`underline font-medium cursor-pointer ${
              isDark ? 'text-blue-300 hover:text-blue-200' : 'text-blue-700 hover:text-blue-800'
            }`}
          >
            {forceFallback ? 'Enable 3D' : '2D Fallback'}
          </button>
          <span aria-hidden="true">·</span>
          <button
            type="button"
            onClick={() => setPhase3Open((v) => !v)}
            className="font-semibold text-[#1d4ed8] hover:underline cursor-pointer"
          >
            India 36 · Journey · Offline
          </button>
        </div>
        <button
          type="button"
          onClick={() => setPhase3Open((v) => !v)}
          className="pointer-events-auto sm:hidden self-start px-3 py-1.5 rounded-lg bg-[#0b1f3a] text-white text-[11px] font-semibold shadow-lg cursor-pointer"
        >
          India 36 · Journey · Offline
        </button>
      </div>

      <Phase3ExplorerDrawer
        open={phase3Open}
        onClose={() => setPhase3Open(false)}
        isDark={isDark}
        isAuthenticated={Boolean(user)}
        activePlace={selectedPlace ?? activeDestination}
        onFlyToPlace={(p) => {
          setSelectedPlace(p);
          setActiveDestination(p);
          handleFlyToPlace(p, prefs.dimensionMode);
        }}
        showToast={showToast}
      />
    </div>
  );
}

export default GlobeExplorerPage;
