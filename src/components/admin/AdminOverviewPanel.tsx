import React, { useCallback, useEffect, useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { RefreshCw, ShieldCheck, BookOpen, Database } from 'lucide-react';
import { apiClient } from '../../services/apiClient';
import { formatINR } from '../../utils/calculations';
import { McpToolsStatusWidget } from './McpToolsStatusWidget';

type OverviewData = Awaited<ReturnType<typeof apiClient.getAdminOverview>>;

interface AdminOverviewPanelProps {
  isRealAdmin: boolean;
  onOpenTab: (tab: 'mcp' | 'rag' | 'bookings' | 'tickets' | 'security') => void;
}

interface PublicHealthSnapshot {
  rag?: { chunksIndexed: number; retriever: string };
  mcp?: { serversRegistered: number; serversConnected: number; toolsDiscovered: number };
}

export function AdminOverviewPanel({ isRealAdmin, onOpenTab }: AdminOverviewPanelProps) {
  const [data, setData] = useState<OverviewData | null>(null);
  const [publicHealth, setPublicHealth] = useState<PublicHealthSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [chartMetric, setChartMetric] = useState<'activity' | 'revenue'>('activity');

  const fetchOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (isRealAdmin) {
        const res = await apiClient.getAdminOverview();
        setData(res);
      } else {
        const resp = await fetch('/api/health/phase1');
        if (resp.ok) {
          const json = (await resp.json()) as PublicHealthSnapshot;
          setPublicHealth(json);
        }
        setData(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load live database metrics.');
    } finally {
      setLoading(false);
    }
  }, [isRealAdmin]);

  useEffect(() => {
    void fetchOverview();
  }, [fetchOverview]);

  if (loading) {
    return (
      <div className="space-y-6" aria-busy="true" aria-label="Loading live overview metrics">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="bg-white rounded-xl border border-slate-200 p-5 space-y-2.5">
              <div className="h-3 w-24 bg-slate-200 rounded animate-pulse" />
              <div className="h-7 w-28 bg-slate-200 rounded animate-pulse" />
              <div className="h-2.5 w-32 bg-slate-100 rounded animate-pulse" />
            </div>
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 p-6 h-[310px]">
            <div className="h-4 w-48 bg-slate-200 rounded animate-pulse mb-4" />
            <div className="h-[220px] w-full bg-slate-100 rounded-lg animate-pulse" />
          </div>
          <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-6 h-[310px]">
            <div className="h-4 w-40 bg-slate-200 rounded animate-pulse mb-4" />
            <div className="h-[220px] w-full bg-slate-100 rounded-lg animate-pulse" />
          </div>
        </div>
      </div>
    );
  }

  if (!isRealAdmin) {
    return (
      <div className="space-y-6">
        <div className="bg-white rounded-xl border border-slate-200 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-bold text-[#0b1f3a] flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#1d4ed8]" />
              Live Database Metrics Require Admin Sign-In
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed max-w-2xl">
              Overview statistics are served exclusively from PostgreSQL via RBAC-protected admin endpoints. Sign in with an administrator account to view live users, bookings, revenue, Smart Planner trips, and support queues.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void fetchOverview()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer shrink-0 self-start sm:self-auto"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white rounded-xl border border-slate-200 p-5">
            <p className="text-xs text-slate-500">RAG Knowledge Chunks</p>
            <p className="text-2xl font-mono font-bold tabular-nums text-[#0b1f3a] mt-1">
              {publicHealth?.rag?.chunksIndexed ?? '—'}
            </p>
            <p className="text-[11px] text-slate-500 mt-1">Public readiness count</p>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-5">
            <p className="text-xs text-slate-500">Connected MCP Servers</p>
            <p className="text-2xl font-mono font-bold tabular-nums text-[#0b1f3a] mt-1">
              {publicHealth?.mcp
                ? `${publicHealth.mcp.serversConnected} / ${publicHealth.mcp.serversRegistered}`
                : '—'}
            </p>
            <p className="text-[11px] text-slate-500 mt-1">Public capability status</p>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-5">
            <p className="text-xs text-slate-500">Discovered MCP Tools</p>
            <p className="text-2xl font-mono font-bold tabular-nums text-[#0b1f3a] mt-1">
              {publicHealth?.mcp?.toolsDiscovered ?? '—'}
            </p>
            <p className="text-[11px] text-slate-500 mt-1">Public registry total</p>
          </div>
        </div>

        <McpToolsStatusWidget
          isRealAdmin={false}
          onOpenFullMcp={() => onOpenTab('mcp')}
        />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="bg-white rounded-xl border border-rose-200 p-6 space-y-3">
        <p className="text-sm font-semibold text-rose-800">Failed to load live overview metrics</p>
        <p className="text-xs text-slate-600">{error ?? 'Unexpected empty response from /api/admin/overview.'}</p>
        <button
          type="button"
          onClick={() => void fetchOverview()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#0b1f3a] rounded-lg hover:bg-[#132d52] cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Retry
        </button>
      </div>
    );
  }

  const series = data.monthlySeries ?? [];
  const modeShare = data.modeShare ?? [];
  const topDestinations = data.topPlannedDestinations ?? [];
  const hasAnyMonthlyActivity = series.some(
    (p) => p.revenueInr > 0 || p.bookingsCount > 0 || p.smartTripsCount > 0
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
        <div className="flex items-center gap-2">
          <Database className="w-3.5 h-3.5 text-[#1d4ed8]" />
          <span className="font-medium text-slate-700">Live PostgreSQL Aggregates</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">
            Updated {data.generatedAt ? new Date(data.generatedAt).toLocaleTimeString('en-IN') : 'now'}
          </span>
        </div>
        <button
          type="button"
          onClick={() => void fetchOverview()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh metrics
        </button>
      </div>

      {/* Primary KPI Grid — 100% live PostgreSQL counts */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <p className="text-xs text-slate-500">Captured Revenue</p>
          <p className="text-2xl font-mono font-bold tabular-nums text-[#0b1f3a] mt-1">
            {formatINR(data.stats.capturedRevenueINR)}
          </p>
          <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
            {data.stats.totalBookings} booking(s) recorded
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <p className="text-xs text-slate-500">Registered Users</p>
          <p className="text-2xl font-mono font-bold tabular-nums text-[#0b1f3a] mt-1">
            {data.stats.totalUsers.toLocaleString('en-IN')}
          </p>
          <button
            type="button"
            onClick={() => onOpenTab('tickets')}
            className="text-[11px] text-slate-500 hover:text-[#1d4ed8] mt-1 tabular-nums cursor-pointer"
          >
            {data.stats.openTickets} open support ticket(s)
          </button>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <p className="text-xs text-slate-500">Smart Planner Trips</p>
          <p className="text-2xl font-mono font-bold tabular-nums text-[#0b1f3a] mt-1">
            {(data.smartPlanner?.totalTrips ?? 0).toLocaleString('en-IN')}
          </p>
          <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
            {data.smartPlanner?.replannedTrips ?? 0} replanned · {data.smartPlanner?.totalItems ?? 0} stops
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <p className="text-xs text-slate-500">RAG Knowledge Base</p>
          <p className="text-2xl font-mono font-bold tabular-nums text-[#0b1f3a] mt-1">
            {(data.knowledgeBase?.totalRagChunks ?? 0).toLocaleString('en-IN')}
          </p>
          <button
            type="button"
            onClick={() => onOpenTab('rag')}
            className="text-[11px] text-slate-500 hover:text-[#1d4ed8] mt-1 inline-flex items-center gap-1 tabular-nums cursor-pointer"
          >
            <BookOpen className="w-3 h-3" />
            {data.knowledgeBase?.citiesCovered ?? 0} cities indexed
          </button>
        </div>
      </div>

      <McpToolsStatusWidget
        isRealAdmin={isRealAdmin}
        onOpenFullMcp={() => onOpenTab('mcp')}
      />

      {/* Real Time-Series & Mode Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-base font-bold text-[#0b1f3a]">
                {chartMetric === 'activity' ? '6-Month Platform Activity' : '6-Month Captured Revenue (INR)'}
              </h2>
              <p className="text-xs text-slate-500">
                Aggregated directly from PostgreSQL records
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setChartMetric('activity')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  chartMetric === 'activity'
                    ? 'bg-white text-[#0b1f3a] shadow-sm'
                    : 'text-slate-600 hover:text-[#0b1f3a]'
                }`}
              >
                Trips &amp; Bookings
              </button>
              <button
                type="button"
                onClick={() => setChartMetric('revenue')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  chartMetric === 'revenue'
                    ? 'bg-white text-[#0b1f3a] shadow-sm'
                    : 'text-slate-600 hover:text-[#0b1f3a]'
                }`}
              >
                Revenue
              </button>
            </div>
          </div>

          {!hasAnyMonthlyActivity ? (
            <div className="h-[220px] flex items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50 px-6 text-center text-xs text-slate-500">
              No bookings, captured payments, or saved Smart Planner trips recorded in the past 6 months yet. Live trends populate automatically as records are created.
            </div>
          ) : (
            <div className="h-[240px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                {chartMetric === 'revenue' ? (
                  <AreaChart data={series}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#64748b' }} />
                    <YAxis tick={{ fontSize: 12, fill: '#64748b' }} />
                    <Tooltip formatter={(val) => formatINR(Number(val ?? 0))} />
                    <Area
                      type="monotone"
                      dataKey="revenueInr"
                      name="Captured Revenue"
                      stroke="#1d4ed8"
                      fill="#dbeafe"
                      strokeWidth={2}
                    />
                  </AreaChart>
                ) : (
                  <AreaChart data={series}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#64748b' }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748b' }} />
                    <Tooltip />
                    <Area
                      type="monotone"
                      dataKey="smartTripsCount"
                      name="Smart Trips"
                      stroke="#1d4ed8"
                      fill="#dbeafe"
                      strokeWidth={2}
                    />
                    <Area
                      type="monotone"
                      dataKey="bookingsCount"
                      name="Bookings"
                      stroke="#0b1f3a"
                      fill="#cbd5e1"
                      strokeWidth={2}
                    />
                  </AreaChart>
                )}
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-6 flex flex-col justify-between gap-5">
          <div>
            <h2 className="text-base font-bold text-[#0b1f3a] mb-1">
              Bookings by Travel Mode
            </h2>
            <p className="text-xs text-slate-500 mb-4">
              Live share across {data.stats.totalBookings} booking(s)
            </p>
            {modeShare.length === 0 ? (
              <div className="h-[140px] flex items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50 px-4 text-center text-xs text-slate-500">
                No live bookings yet. Mode distribution renders here once bookings exist.
              </div>
            ) : (
              <div className="h-[160px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={modeShare} layout="vertical" margin={{ left: 8 }}>
                    <XAxis type="number" hide />
                    <YAxis type="category" dataKey="mode" width={92} tick={{ fontSize: 12, fill: '#334155' }} />
                    <Tooltip formatter={(val) => `${val}%`} />
                    <Bar dataKey="share" fill="#0b1f3a" radius={[0, 4, 4, 0]} barSize={16} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-slate-100">
            <h3 className="text-xs font-semibold text-slate-700 mb-2">
              Top Saved Smart Planner Destinations
            </h3>
            {topDestinations.length === 0 ? (
              <p className="text-xs text-slate-500">
                No saved Smart Planner trips yet.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 text-xs">
                {topDestinations.map((dest) => (
                  <li key={dest.destination} className="py-1.5 flex items-center justify-between gap-2">
                    <span className="text-slate-700 truncate">{dest.destination}</span>
                    <span className="font-mono tabular-nums font-semibold text-[#0b1f3a]">
                      {dest.count}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
