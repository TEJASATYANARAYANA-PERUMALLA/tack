import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Network,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Lock,
  ShieldCheck,
  Search,
  Wrench,
  ArrowRight,
  KeyRound,
  PauseCircle,
} from 'lucide-react';
import { apiClient } from '../../services/apiClient';
import { Button } from '../ui/Button';

interface NormalizedToolRow {
  toolName: string;
  description: string;
  serverKey: string;
  serverName: string;
  category: string;
  transportType: string;
  serverStatus: string;
  authStatus: string;
  requiresAuth: boolean;
  requiresConfirmation: boolean;
}

interface NormalizedServerSummary {
  serverKey: string;
  name: string;
  category: string;
  transportType: string;
  status: string;
  authStatus: string;
  toolsCount: number;
  totalCalls?: number;
  errors?: number;
  lastConnectedAt?: string | null;
}

interface McpToolsStatusWidgetProps {
  isRealAdmin: boolean;
  onOpenFullMcp: () => void;
}

function statusMeta(status: string): {
  label: string;
  dotClass: string;
  badgeClass: string;
  Icon: React.ComponentType<{ className?: string }>;
} {
  const s = status.toLowerCase();
  if (s === 'connected' || s === 'ok') {
    return {
      label: 'Operational',
      dotClass: 'bg-emerald-500',
      badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
      Icon: CheckCircle2,
    };
  }
  if (s === 'awaiting_credentials') {
    return {
      label: 'Awaiting Credentials',
      dotClass: 'bg-amber-500',
      badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
      Icon: KeyRound,
    };
  }
  if (s === 'disabled') {
    return {
      label: 'Disabled',
      dotClass: 'bg-slate-400',
      badgeClass: 'bg-slate-100 text-slate-600 border-slate-200',
      Icon: PauseCircle,
    };
  }
  if (s === 'error' || s === 'failed') {
    return {
      label: 'Error',
      dotClass: 'bg-rose-500',
      badgeClass: 'bg-rose-50 text-rose-800 border-rose-200',
      Icon: XCircle,
    };
  }
  return {
    label: status || 'Disconnected',
    dotClass: 'bg-slate-400',
    badgeClass: 'bg-slate-50 text-slate-700 border-slate-200',
    Icon: AlertTriangle,
  };
}

export function McpToolsStatusWidget({
  isRealAdmin,
  onOpenFullMcp,
}: McpToolsStatusWidgetProps) {
  const [servers, setServers] = useState<NormalizedServerSummary[]>([]);
  const [tools, setTools] = useState<NormalizedToolRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastFetched, setLastFetched] = useState<string | null>(null);
  const [sourceMode, setSourceMode] = useState<'admin_live' | 'public_readonly'>('public_readonly');
  const [totalCalls, setTotalCalls] = useState<number | null>(null);
  const [totalErrors, setTotalErrors] = useState<number | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'operational' | 'awaiting_credentials' | 'auth_required' | 'confirm_required' | 'inactive'
  >('all');
  const [serverFilter, setServerFilter] = useState<string>('all');

  const fetchStatus = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (isRealAdmin) {
        const res = await apiClient.getAdminMcpServers();
        const nextServers: NormalizedServerSummary[] = res.servers.map((s) => ({
          serverKey: s.serverKey,
          name: s.name,
          category: s.category,
          transportType: s.transportType,
          status: s.lastStatus,
          authStatus: s.authStatus,
          toolsCount: s.toolsCount,
          totalCalls: s.usage?.totalCalls ?? 0,
          errors: s.usage?.errors ?? 0,
          lastConnectedAt: s.lastConnectedAt,
        }));
        const nextTools: NormalizedToolRow[] = res.servers.flatMap((s) =>
          (s.tools ?? []).map((t) => ({
            toolName: t.toolName,
            description: t.description,
            serverKey: s.serverKey,
            serverName: s.name,
            category: s.category,
            transportType: s.transportType,
            serverStatus: s.lastStatus,
            authStatus: s.authStatus,
            requiresAuth: Boolean(t.requiresAuth),
            requiresConfirmation: Boolean(t.requiresConfirmation),
          }))
        );
        setServers(nextServers);
        setTools(nextTools);
        setTotalCalls(res.summary?.totalCalls ?? 0);
        setTotalErrors(res.summary?.totalErrors ?? 0);
        setSourceMode('admin_live');
      } else {
        const res = await fetch('/api/mcp/capabilities');
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as {
          domains: Array<{
            serverKey: string;
            name: string;
            category: string;
            transportType: string;
            authStatus: string;
            status: string;
            toolsCount: number;
            tools: Array<{
              toolName: string;
              description: string;
              requiresAuth: boolean;
              requiresConfirmation: boolean;
            }>;
          }>;
        };
        const domains = Array.isArray(data.domains) ? data.domains : [];
        setServers(
          domains.map((d) => ({
            serverKey: d.serverKey,
            name: d.name,
            category: d.category,
            transportType: d.transportType,
            status: d.status,
            authStatus: d.authStatus,
            toolsCount: d.toolsCount,
          }))
        );
        setTools(
          domains.flatMap((d) =>
            (d.tools ?? []).map((t) => ({
              toolName: t.toolName,
              description: t.description,
              serverKey: d.serverKey,
              serverName: d.name,
              category: d.category,
              transportType: d.transportType,
              serverStatus: d.status,
              authStatus: d.authStatus,
              requiresAuth: Boolean(t.requiresAuth),
              requiresConfirmation: Boolean(t.requiresConfirmation),
            }))
          )
        );
        setTotalCalls(null);
        setTotalErrors(null);
        setSourceMode('public_readonly');
      }
      setLastFetched(new Date().toLocaleTimeString('en-IN'));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load MCP tool status.');
    } finally {
      setLoading(false);
    }
  }, [isRealAdmin]);

  useEffect(() => {
    void fetchStatus();
  }, [fetchStatus]);

  const metrics = useMemo(() => {
    const connectedServers = servers.filter((s) => s.status === 'connected').length;
    const awaitingCreds = servers.filter((s) => s.status === 'awaiting_credentials').length;
    const operationalTools = tools.filter((t) => t.serverStatus === 'connected').length;
    const gatedTools = tools.filter((t) => t.requiresAuth || t.requiresConfirmation).length;
    return {
      totalServers: servers.length,
      connectedServers,
      awaitingCreds,
      totalTools: tools.length,
      operationalTools,
      gatedTools,
    };
  }, [servers, tools]);

  const filteredTools = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tools.filter((t) => {
      if (serverFilter !== 'all' && t.serverKey !== serverFilter) return false;
      if (statusFilter === 'operational' && t.serverStatus !== 'connected') return false;
      if (statusFilter === 'awaiting_credentials' && t.serverStatus !== 'awaiting_credentials')
        return false;
      if (statusFilter === 'auth_required' && !t.requiresAuth) return false;
      if (statusFilter === 'confirm_required' && !t.requiresConfirmation) return false;
      if (
        statusFilter === 'inactive' &&
        t.serverStatus !== 'disabled' &&
        t.serverStatus !== 'disconnected' &&
        t.serverStatus !== 'error'
      ) {
        return false;
      }
      if (!q) return true;
      return (
        t.toolName.toLowerCase().includes(q) ||
        t.serverName.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q)
      );
    });
  }, [tools, searchQuery, statusFilter, serverFilter]);

  return (
    <section
      aria-label="MCP Tools Operational Status"
      className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Network className="w-5 h-5 text-[#1d4ed8]" />
            <h2 className="text-base font-bold text-[#0b1f3a]">
              Registered MCP Tools — Operational Status
            </h2>
            <span
              className={`px-2 py-0.5 rounded text-[10px] font-semibold border ${
                sourceMode === 'admin_live'
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-sky-50 text-sky-700 border-sky-200'
              }`}
            >
              {sourceMode === 'admin_live' ? 'Admin Live Telemetry' : 'Read-Only Capabilities'}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Official <span className="font-mono">@modelcontextprotocol/sdk</span> tool registry health, server transport, and access policies.
            {lastFetched ? ` Updated ${lastFetched}.` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button variant="outline" size="sm" onClick={() => void fetchStatus()} disabled={loading}>
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          <Button variant="primary" size="sm" onClick={onOpenFullMcp}>
            Manage MCP
            <ArrowRight className="w-3.5 h-3.5" />
          </Button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5">
          <p className="text-[11px] text-slate-500">Registered Tools</p>
          <p className="text-2xl font-mono font-bold text-[#0b1f3a] mt-0.5">
            {metrics.totalTools}
          </p>
          <p className="text-[11px] text-emerald-700 mt-0.5">
            {metrics.operationalTools} operational
          </p>
        </div>
        <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5">
          <p className="text-[11px] text-slate-500">Connected Servers</p>
          <p className="text-2xl font-mono font-bold text-[#0b1f3a] mt-0.5">
            {metrics.connectedServers}/{metrics.totalServers}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {metrics.awaitingCreds} awaiting secret
          </p>
        </div>
        <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5">
          <p className="text-[11px] text-slate-500">Policy-Gated Tools</p>
          <p className="text-2xl font-mono font-bold text-[#0b1f3a] mt-0.5">
            {metrics.gatedTools}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">Auth or confirmation</p>
        </div>
        <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5">
          <p className="text-[11px] text-slate-500">
            {totalCalls !== null ? 'Total Invocations' : 'Optional Providers'}
          </p>
          <p className="text-2xl font-mono font-bold text-[#0b1f3a] mt-0.5">
            {totalCalls !== null ? totalCalls : metrics.awaitingCreds}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {totalErrors !== null
              ? `${totalErrors} error(s) logged`
              : 'No secrets exposed'}
          </p>
        </div>
      </div>

      {/* Server Domain Status Row */}
      {servers.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {servers.map((srv) => {
            const meta = statusMeta(srv.status);
            const active = serverFilter === srv.serverKey;
            return (
              <button
                key={srv.serverKey}
                type="button"
                onClick={() =>
                  setServerFilter((prev) => (prev === srv.serverKey ? 'all' : srv.serverKey))
                }
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#eff6ff] border-[#1d4ed8] text-[#0b1f3a]'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span className={`w-2 h-2 rounded-full ${meta.dotClass}`} />
                <span className="font-semibold">{srv.category.replace(/_/g, ' ')}</span>
                <span className="font-mono text-[10px] text-slate-500">{srv.toolsCount}t</span>
                <span className="text-[10px] text-slate-400">{srv.transportType}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Search & Filters */}
      <div className="flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search tool name, server, or capability..."
            aria-label="Search registered MCP tools"
            className="w-full pl-8.5 pr-3 py-2 text-xs rounded-lg border border-slate-300 focus:border-[#1d4ed8] focus:outline-none"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
          aria-label="Filter MCP tools by status"
          className="px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white focus:border-[#1d4ed8] focus:outline-none"
        >
          <option value="all">All Tools ({tools.length})</option>
          <option value="operational">Operational</option>
          <option value="awaiting_credentials">Awaiting Credentials</option>
          <option value="auth_required">Auth Required</option>
          <option value="confirm_required">Confirmation Required</option>
          <option value="inactive">Disabled / Error</option>
        </select>
      </div>

      {/* Error or Table */}
      {error ? (
        <div className="rounded-xl bg-rose-50 border border-rose-200 p-4 text-xs text-rose-800 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>Unable to reach MCP registry: {error}</span>
        </div>
      ) : loading && tools.length === 0 ? (
        <div className="rounded-xl bg-slate-50 border border-slate-200 p-6 text-center text-xs text-slate-500">
          Loading registered MCP tools…
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-3 font-semibold">Tool</th>
                <th className="py-2.5 px-3 font-semibold">Server / Transport</th>
                <th className="py-2.5 px-3 font-semibold">Status</th>
                <th className="py-2.5 px-3 font-semibold">Safety Policy</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredTools.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-6 px-3 text-center text-slate-500">
                    No registered MCP tools match your filter.
                  </td>
                </tr>
              ) : (
                filteredTools.map((tool) => {
                  const meta = statusMeta(tool.serverStatus);
                  const StatusIcon = meta.Icon;
                  return (
                    <tr key={`${tool.serverKey}:${tool.toolName}`} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-3 align-top">
                        <div className="flex items-center gap-1.5 font-mono font-semibold text-[#0b1f3a]">
                          <Wrench className="w-3 h-3 text-[#1d4ed8] shrink-0" />
                          <span>{tool.toolName}</span>
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-1 max-w-md">
                          {tool.description}
                        </p>
                      </td>
                      <td className="py-2.5 px-3 align-top whitespace-nowrap">
                        <p className="font-medium text-slate-700">{tool.category.replace(/_/g, ' ')}</p>
                        <p className="font-mono text-[10px] text-slate-400">{tool.transportType}</p>
                      </td>
                      <td className="py-2.5 px-3 align-top whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-semibold ${meta.badgeClass}`}
                        >
                          <StatusIcon className="w-3 h-3" />
                          {meta.label}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 align-top">
                        <div className="flex flex-wrap gap-1">
                          {tool.requiresAuth ? (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 text-[10px] font-medium">
                              <Lock className="w-2.5 h-2.5" /> Auth
                            </span>
                          ) : null}
                          {tool.requiresConfirmation ? (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 text-[10px] font-medium">
                              <ShieldCheck className="w-2.5 h-2.5" /> Confirm
                            </span>
                          ) : null}
                          {!tool.requiresAuth && !tool.requiresConfirmation && (
                            <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-medium">
                              Public read
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}

      {!isRealAdmin && (
        <p className="text-[11px] text-slate-500">
          Showing public read-only capabilities from <span className="font-mono">/api/mcp/capabilities</span>. Sign in with an <strong>ADMIN</strong> account to view live call/error telemetry and manage server connections.
        </p>
      )}
    </section>
  );
}
