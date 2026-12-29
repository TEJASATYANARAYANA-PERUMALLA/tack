import { useEffect, useMemo, useRef } from 'react';
import {
  LngLatBounds,
  Map as MapLibreMap,
  Marker,
  NavigationControl,
  Popup,
  setWorkerUrl,
} from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import type { SmartItineraryItemDTO } from '../../services/smartPlannerApi';

if (typeof window !== 'undefined' && typeof setWorkerUrl === 'function') {
  setWorkerUrl(maplibreWorkerUrl);
}

export const SMART_DAY_COLORS = ['#1d4ed8', '#059669', '#d97706', '#7c3aed', '#e11d48', '#0891b2'];

interface SmartItineraryMapProps {
  items: SmartItineraryItemDTO[];
  selectedDay: number | 'all';
  activeItemId?: string | null;
  onSelectStop?: (itemId: string) => void;
  heightClass?: string;
}

function isValidCoord(lat: number | null, lng: number | null): lat is number {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

export function SmartItineraryMap({
  items,
  selectedDay,
  activeItemId = null,
  onSelectStop,
  heightClass = 'h-[420px]',
}: SmartItineraryMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markersRef = useRef<Array<{ id: string; marker: Marker; el: HTMLButtonElement; lngLat: [number, number] }>>([]);
  const onSelectStopRef = useRef(onSelectStop);
  onSelectStopRef.current = onSelectStop;

  const stops = useMemo(
    () =>
      items
        .filter(
          (it) =>
            it.status !== 'skipped' &&
            it.slot !== 'Food' &&
            it.slot !== 'Transport' &&
            it.slot !== 'Stay' &&
            (selectedDay === 'all' || it.dayNumber === selectedDay) &&
            isValidCoord(it.lat, it.lng)
        )
        .sort((a, b) => a.dayNumber - b.dayNumber || a.sortOrder - b.sortOrder),
    [items, selectedDay]
  );

  const visibleDays = useMemo(() => {
    const set = new Set<number>();
    stops.forEach((s) => set.add(s.dayNumber));
    return Array.from(set).sort((a, b) => a - b);
  }, [stops]);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = new MapLibreMap({
      container: containerRef.current,
      style: 'https://tiles.openfreemap.org/styles/liberty',
      center: [83.3236, 17.7143],
      zoom: 11,
      attributionControl: { compact: true },
    });
    map.addControl(new NavigationControl({ showCompass: false }), 'top-right');
    mapRef.current = map;

    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            map.resize();
          })
        : null;
    if (resizeObserver && containerRef.current) {
      resizeObserver.observe(containerRef.current);
    }

    return () => {
      resizeObserver?.disconnect();
      markersRef.current.forEach((m) => m.marker.remove());
      markersRef.current = [];
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const updateOverlays = () => {
      markersRef.current.forEach((m) => m.marker.remove());
      markersRef.current = [];

      const lineSourceId = 'yatra-route-line';
      if (map.getLayer(lineSourceId)) map.removeLayer(lineSourceId);
      if (map.getSource(lineSourceId)) map.removeSource(lineSourceId);

      if (stops.length === 0) return;

      const coords: Array<[number, number]> = stops.map((s) => [s.lng as number, s.lat as number]);

      if (coords.length >= 2) {
        map.addSource(lineSourceId, {
          type: 'geojson',
          data: {
            type: 'Feature',
            properties: {},
            geometry: { type: 'LineString', coordinates: coords },
          },
        });
        map.addLayer({
          id: lineSourceId,
          type: 'line',
          source: lineSourceId,
          paint: {
            'line-color': '#1d4ed8',
            'line-width': 2.5,
            'line-dasharray': [2, 2],
            'line-opacity': 0.78,
          },
        });
      }

      const bounds = new LngLatBounds();

      stops.forEach((stop, idx) => {
        const lng = stop.lng as number;
        const lat = stop.lat as number;
        bounds.extend([lng, lat]);

        const color = SMART_DAY_COLORS[(stop.dayNumber - 1) % SMART_DAY_COLORS.length];
        const el = document.createElement('button');
        el.type = 'button';
        el.className =
          'w-7 h-7 rounded-full text-white text-xs font-bold flex items-center justify-center shadow-md border-2 border-white cursor-pointer transition-transform duration-150 focus:outline-none focus:ring-2 focus:ring-[#0b1f3a]';
        el.style.backgroundColor = color;
        el.textContent = String(idx + 1);
        el.setAttribute('aria-label', `Stop ${idx + 1}, Day ${stop.dayNumber}: ${stop.title}`);
        el.dataset.stopId = stop.id;
        el.addEventListener('click', () => {
          onSelectStopRef.current?.(stop.id);
        });

        const popupNode = document.createElement('div');
        popupNode.className = 'text-xs leading-snug max-w-[220px]';
        const heading = document.createElement('div');
        heading.className = 'font-semibold text-slate-900';
        heading.textContent = `Day ${stop.dayNumber} · ${stop.slot}`;
        const title = document.createElement('div');
        title.className = 'text-slate-700 mt-0.5 font-medium';
        title.textContent = stop.title;
        const meta = document.createElement('div');
        meta.className = 'text-slate-500 mt-1';
        meta.textContent = `${stop.indoor ? 'Indoor' : 'Outdoor'} · ${stop.durationMinutes}m · Est. ₹${stop.costInr}`;
        popupNode.append(heading, title, meta);
        if (stop.distanceFromPrevKm != null) {
          const dist = document.createElement('div');
          dist.className = 'text-blue-700 mt-0.5 font-medium';
          dist.textContent = `${stop.distanceFromPrevKm} km (${stop.distanceSource === 'road' ? 'Road · OSRM' : 'Straight-line est.'})`;
          popupNode.append(dist);
        }

        const marker = new Marker({ element: el })
          .setLngLat([lng, lat])
          .setPopup(new Popup({ offset: 20, closeButton: true }).setDOMContent(popupNode))
          .addTo(map);
        markersRef.current.push({ id: stop.id, marker, el, lngLat: [lng, lat] });
      });

      if (stops.length === 1) {
        map.easeTo({ center: coords[0], zoom: 13, duration: 400 });
      } else if (!bounds.isEmpty()) {
        map.fitBounds(bounds, { padding: 48, maxZoom: 14, duration: 400 });
      }
    };

    if (map.isStyleLoaded()) {
      updateOverlays();
    } else {
      map.once('load', updateOverlays);
    }
  }, [stops]);

  // Synchronize active marker highlight + popup + smooth pan when itinerary card is selected
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    markersRef.current.forEach(({ id, marker, el, lngLat }) => {
      const isActive = Boolean(activeItemId) && id === activeItemId;
      el.style.transform = isActive ? 'scale(1.28)' : 'scale(1)';
      el.style.zIndex = isActive ? '20' : '1';
      el.style.boxShadow = isActive
        ? '0 0 0 3px #0b1f3a, 0 8px 18px rgba(11, 31, 58, 0.28)'
        : '0 2px 6px rgba(15, 23, 42, 0.25)';

      const popup = marker.getPopup();
      if (isActive) {
        map.easeTo({
          center: lngLat,
          zoom: Math.max(map.getZoom(), 12.6),
          duration: 380,
        });
        if (popup && !popup.isOpen()) {
          marker.togglePopup();
        }
      } else if (popup && popup.isOpen()) {
        marker.togglePopup();
      }
    });
  }, [activeItemId]);

  return (
    <div
      data-testid="smart-itinerary-map"
      className={`relative rounded-xl overflow-hidden border border-slate-200 bg-slate-100 w-full ${heightClass}`}
    >
      <div ref={containerRef} className="w-full h-full" />

      {visibleDays.length > 0 && (
        <div className="absolute top-2.5 left-2.5 bg-white/95 backdrop-blur px-2.5 py-1.5 rounded-lg border border-slate-200 text-[11px] text-slate-700 shadow-sm flex flex-wrap items-center gap-2.5">
          {visibleDays.map((d) => (
            <span key={d} className="inline-flex items-center gap-1 font-medium tabular-nums">
              <span
                className="w-2.5 h-2.5 rounded-full inline-block"
                style={{ backgroundColor: SMART_DAY_COLORS[(d - 1) % SMART_DAY_COLORS.length] }}
                aria-hidden="true"
              />
              Day {d}
            </span>
          ))}
        </div>
      )}

      {stops.length === 0 && (
        <div className="absolute inset-0 flex items-center justify-center bg-slate-50/90 text-xs text-slate-600 px-6 text-center leading-relaxed">
          Coordinates are unavailable for this custom destination selection. Choose one of the 10 curated Indian cities (such as Visakhapatnam, Varanasi, Kochi, Goa, Jaipur, or New Delhi) to plot synced pins.
        </div>
      )}

      <div className="absolute bottom-2 left-2 bg-white/95 backdrop-blur px-2.5 py-1 rounded-md border border-slate-200 text-[11px] text-slate-600 shadow-sm">
        MapLibre + OpenFreeMap · OpenStreetMap
      </div>
    </div>
  );
}
