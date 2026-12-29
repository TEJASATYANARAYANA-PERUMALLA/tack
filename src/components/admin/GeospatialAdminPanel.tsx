import React, { useEffect, useState } from 'react';
import { Globe2, RefreshCw, Route, Search, CheckCircle2, AlertTriangle } from 'lucide-react';
import { apiClient } from '../../services/apiClient';
import { Button } from '../ui/Button';
import { formatBytes } from '../../utils/offlineMapStore';

interface Props {
  isRealAdmin: boolean;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export function GeospatialAdminPanel({ isRealAdmin, showToast }: Props) {
  const [overview, setOverview] = useState<Awaited<ReturnType<typeof apiClient.getAdminGeospatialOverview>> | null>(null);
  const [loading, setLoading] = useState(false);
  const [geocodeOut, setGeocodeOut] = useState<string>('');
  const [routeOut, setRouteOut] = useState<string>('');
  const [testing, setTesting] = useState<'geo' | 'route' | null>(null);

  const load = async () => {
    if (!isRealAdmin) return;
    setLoading(true);
    try {
      const data = await apiClient.getAdminGeospatialOverview();
      setOverview(data);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load geospatial monitoring.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isRealAdmin]);

  const handleTestGeocode = async () => {
    setTesting('geo');
    try {
      const res = await apiClient.testAdminGeocode('Hyderabad');
      setGeocodeOut(
        `${res.provider}: ${res.resultCount} result(s) in ${res.latencyMs}ms${res.cacheHit ? ' (cache hit)' : ''}${res.sample ? ` — ${res.sample.name} (${res.sample.lat.toFixed(3)}, ${res.sample.lng.toFixed(3)})` : ''}`
      );
      showToast('Geocoding test completed.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Geocoding test failed.', 'error');
    } finally {
      setTesting(null);
    }
  };

  const handleTestRoute = async () => {
    setTesting('route');
    try {
      const res = await apiClient.testAdminRoute('driving');
      setRouteOut(
        res.ok
          ? `${res.provider}: ${((res.distanceMeters ?? 0) / 1000).toFixed(2)} km, ${Math.round((res.durationSeconds ?? 0) / 60)} min in ${res.latencyMs}ms${res.cacheHit ? ' (cache hit)' : ''}`
          : `Fallback warning: ${res.warning ?? 'Unavailable'}`
      );
      showToast(res.ok ? 'Routing test completed.' : 'Routing test fell back.', res.ok ? 'success' : 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Routing test failed.', 'error');
    } finally {
      setTesting(null);
    }
  };

  if (!isRealAdmin) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-2">
        <h2 className="text-lg font-bold text-[#0b1f3a] flex items-center gap-2">
          <Globe2 className="w-5 h-5 text-[#1d4ed8]" /> Maps &amp; Geospatial Management
        </h2>
        <p className="text-sm text-slate-600">
          Map providers, cache hit rates, India/global dataset counts, offline pack usage, and live geocoding/routing diagnostics require an authenticated <strong>ADMIN</strong> account.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#0b1f3a] flex items-center gap-2">
            <Globe2 className="w-5 h-5 text-[#1d4ed8]" /> Maps &amp; Geospatial Management
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Zero-budget open-source stack monitoring — zero secret values exposed.
          </p>
        </div>
        <Button size="sm" variant="outline" onClick={() => void load()} disabled={loading}>
          <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </Button>
      </div>

      {overview && (
        <>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <p className="text-xs text-slate-500">Global Countries</p>
              <p className="text-2xl font-bold text-[#0b1f3a] mt-1 tabular-nums">{overview.datasets.countries}</p>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <p className="text-xs text-slate-500">India States + UTs</p>
              <p className="text-2xl font-bold text-[#0b1f3a] mt-1 tabular-nums">{overview.datasets.indiaStatesAndUts}</p>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <p className="text-xs text-slate-500">Temples &amp; Attractions</p>
              <p className="text-2xl font-bold text-[#0b1f3a] mt-1 tabular-nums">
                {overview.datasets.temples + overview.datasets.countryAttractions}
              </p>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <p className="text-xs text-slate-500">Cache Hit Rate</p>
              <p className="text-2xl font-bold text-[#0b1f3a] mt-1 tabular-nums">{overview.telemetry.cacheHitRatePct}%</p>
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-2.5 text-sm">
              <h3 className="font-semibold text-[#0b1f3a]">Configured Open-Source Providers</h3>
              <div className="flex justify-between gap-2 text-xs">
                <span className="text-slate-500">Vector Tiles</span>
                <span className="font-medium text-emerald-700 inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" /> {overview.config.tiles.providerName}
                </span>
              </div>
              <div className="flex justify-between gap-2 text-xs">
                <span className="text-slate-500">Geocoding</span>
                <span className="font-medium text-[#0b1f3a]">{overview.config.geocoding.providerName}</span>
              </div>
              <div className="flex justify-between gap-2 text-xs">
                <span className="text-slate-500">Routing</span>
                <span className="font-medium text-[#0b1f3a]">
                  {overview.config.routing.providerName}
                  {overview.config.routing.isPublicDemo ? ' (Demo)' : ''}
                </span>
              </div>
              <div className="flex justify-between gap-2 text-xs">
                <span className="text-slate-500">Terrain</span>
                <span className="font-medium text-amber-700 inline-flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5" />{' '}
                  {overview.config.terrain.available ? overview.config.terrain.providerName : 'Not configured (flat fallback)'}
                </span>
              </div>
              <div className="flex justify-between gap-2 text-xs">
                <span className="text-slate-500">Offline Travel Packs</span>
                <span className="font-medium text-[#0b1f3a] tabular-nums">
                  {overview.offline.registeredPacks} ({formatBytes(overview.offline.totalBytesReported)})
                </span>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
              <h3 className="font-semibold text-[#0b1f3a] text-sm">Live Diagnostics &amp; Usage</h3>
              <div className="flex flex-wrap gap-2 text-xs text-slate-600 tabular-nums">
                <span>Requests: <strong>{overview.telemetry.totalRequests}</strong></span>
                <span>· Errors: <strong>{overview.telemetry.errorRequests}</strong></span>
                <span>· Avg Latency: <strong>{overview.telemetry.avgLatencyMs}ms</strong></span>
                <span>· Cached Routes: <strong>{overview.datasets.cachedRoutes}</strong></span>
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                <Button size="sm" variant="outline" onClick={() => void handleTestGeocode()} disabled={testing !== null}>
                  <Search className="w-3.5 h-3.5 mr-1.5" /> {testing === 'geo' ? 'Testing…' : 'Test Geocoding'}
                </Button>
                <Button size="sm" variant="outline" onClick={() => void handleTestRoute()} disabled={testing !== null}>
                  <Route className="w-3.5 h-3.5 mr-1.5" /> {testing === 'route' ? 'Testing…' : 'Test Routing'}
                </Button>
              </div>
              {geocodeOut && <p className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">{geocodeOut}</p>}
              {routeOut && <p className="text-xs text-blue-800 bg-blue-50 border border-blue-200 rounded-lg px-3 py-2">{routeOut}</p>}
              <p className="text-[11px] text-slate-500">{overview.offline.baseMapTilesOfflinePolicy}</p>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
