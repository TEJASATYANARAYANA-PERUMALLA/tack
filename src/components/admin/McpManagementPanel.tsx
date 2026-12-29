import React, { useEffect, useState, useCallback } from 'react';
import {
  Network,
  RefreshCw,
  Plus,
  Plug,
  Unplug,
  Power,
  Trash2,
  Activity,
  Wrench,
  BookOpen,
  ShieldAlert,
  Play,
  X,
  CheckCircle2,
  AlertTriangle,
  KeyRound,
} from 'lucide-react';
import { apiClient } from '../../services/apiClient';
import { Button } from '../ui/Button';

type McpServerView = {
  id: string;
  serverKey: string;
  name: string;
  description: string;
  category: string;
  transportType: string;
  endpointUrl: string | null;
  stdioCommandKey: string | null;
  authEnvVar: string | null;
  authStatus: 'NO_KEY_REQUIRED' | 'CONFIGURED' | 'MISSING_CREDENTIALS';
  enabled: boolean;
  isBuiltIn: boolean;
  isApproved: boolean;
  connectedInMemory: boolean;
  lastStatus: string;
  lastConnectedAt: string | null;
  lastFailedAt: string | null;
  lastError: string | null;
  timeoutMs: number;
  toolsCount: number;
  resourcesCount: number;
  promptsCount: number;
  usage: {
    totalCalls: number;
    errors: number;
    cacheHits: number;
  };
  tools: Array<{
    toolName: string;
    description: string;
    requiresAuth: boolean;
    requiresConfirmation: boolean;
  }>;
  resources: Array<{
    uri: string;
    name: string;
    kind: string;
    description: string;
  }>;
};

type McpOverviewResponse = {
  servers: McpServerView[];
  allowlist: {
    allowedStdioKeys: Array<{ key: string; label: string; description: string }>;
    approvedHosts: string[];
    allowedAuthEnvVars: string[];
  };
  summary: {
    totalServers: number;
    connectedServers: number;
    awaitingCredentials: number;
    disabledServers: number;
    totalTools: number;
    totalResources: number;
    totalPrompts: number;
    totalCalls: number;
    totalErrors: number;
  };
};

type McpLogsResponse = {
  usage: Array<{
    id: string;
    serverKey: string;
    toolName: string;
    actionType: string;
    status: string;
    durationMs: number;
    cacheHit: boolean;
    errorCode: string | null;
    sanitizedSummary: string;
    createdAt: string;
  }>;
  audit: Array<{
    id: string;
    actorEmail: string;
    serverKey: string;
    action: string;
    outcome: string;
    details: string;
    createdAt: string;
  }>;
};

interface Props {
  isRealAdmin: boolean;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

function statusStyles(status: string): string {
  switch (status) {
    case 'connected':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'awaiting_credentials':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    case 'error':
      return 'bg-rose-50 text-rose-700 border-rose-200';
    case 'disabled':
      return 'bg-slate-100 text-slate-500 border-slate-200';
    default:
      return 'bg-sky-50 text-sky-700 border-sky-200';
  }
}

export function McpManagementPanel({ isRealAdmin, showToast }: Props) {
  const [data, setData] = useState<McpOverviewResponse | null>(null);
  const [logs, setLogs] = useState<McpLogsResponse | null>(null);
  const [subView, setSubView] = useState<'servers' | 'logs'>('servers');
  const [loading, setLoading] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [inspectServer, setInspectServer] = useState<McpServerView | null>(null);
  const [testToolResult, setTestToolResult] = useState<string | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [confirmAction, setConfirmAction] = useState<{
    title: string;
    message: string;
    actionLabel: string;
    destructive?: boolean;
    onConfirm: () => Promise<void>;
  } | null>(null);

  // Add server form state
  const [formKey, setFormKey] = useState('');
  const [formName, setFormName] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [formCategory, setFormCategory] = useState('weather');
  const [formTransport, setFormTransport] = useState<'streamable_http' | 'stdio'>('streamable_http');
  const [formEndpoint, setFormEndpoint] = useState('');
  const [formStdioKey, setFormStdioKey] = useState('tripmate_stdio_readonly');
  const [formAuthEnv, setFormAuthEnv] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    if (!isRealAdmin) return;
    setLoading(true);
    try {
      const [overview, logData] = await Promise.all([
        apiClient.getAdminMcpServers(),
        apiClient.getAdminMcpLogs(40),
      ]);
      setData(overview);
      setLogs(logData);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load MCP ecosystem status.', 'error');
    } finally {
      setLoading(false);
    }
  }, [isRealAdmin, showToast]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  if (!isRealAdmin) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
        <div className="flex items-center gap-2.5">
          <Network className="w-5 h-5 text-[#1d4ed8]" />
          <h2 className="text-lg font-bold text-[#0b1f3a]">MCP Ecosystem Management</h2>
        </div>
        <p className="text-sm text-slate-600">
          Model Context Protocol (MCP) server registration, connection diagnostics, tool discovery, and audit logs are strictly enforced server-side and restricted to authenticated <strong>ADMIN</strong> accounts.
        </p>
        <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-xs text-slate-600 space-y-1.5">
          <p className="font-semibold text-[#0b1f3a]">Zero-Secret Security Guarantee</p>
          <p>
            API keys and tokens are never stored in the database or displayed in this dashboard. Servers reference only allowlisted server-side secret names and strictly verified HTTPS hosts or approved local stdio handlers.
          </p>
        </div>
      </div>
    );
  }

  const runServerAction = async (serverKey: string, label: string, fn: () => Promise<unknown>) => {
    setBusyKey(serverKey);
    try {
      await fn();
      showToast(label, 'success');
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'MCP action failed.', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const handleAddServer = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (formKey.trim().length < 3 || formName.trim().length < 2) {
      setFormError('Please provide a valid server key and display name.');
      return;
    }
    if (formTransport === 'streamable_http' && !formEndpoint.startsWith('https://')) {
      setFormError('Remote MCP servers must use an approved HTTPS URL.');
      return;
    }
    try {
      await apiClient.addAdminMcpServer({
        serverKey: formKey.trim(),
        name: formName.trim(),
        description: formDesc.trim(),
        category: formCategory,
        transportType: formTransport,
        endpointUrl: formTransport === 'streamable_http' ? formEndpoint.trim() : undefined,
        stdioCommandKey: formTransport === 'stdio' ? formStdioKey : undefined,
        authEnvVar: formAuthEnv.trim() || undefined,
      });
      showToast(`Registered MCP server "${formName.trim()}".`, 'success');
      setShowAddModal(false);
      setFormKey('');
      setFormName('');
      setFormDesc('');
      setFormEndpoint('');
      setFormAuthEnv('');
      await loadAll();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not register server.');
    }
  };

  const handleSafeToolTest = async (serverKey: string, toolName: string, requiresConfirmation: boolean) => {
    setTestToolResult('Running safe MCP tool call…');
    try {
      const sampleArgs: Record<string, unknown> =
        toolName === 'weather_current_forecast'
          ? { destination: 'Hyderabad' }
          : toolName === 'currency_convert'
            ? { amount: 100, from: 'USD', to: 'INR' }
            : toolName === 'knowledge_country_info'
              ? { query: 'India' }
              : toolName === 'places_search'
                ? { query: 'Charminar' }
                : toolName === 'knowledge_rag_search'
                  ? { query: 'Hyderabad' }
                  : {};
      const res = await apiClient.executeAdminMcpToolTest(
        serverKey,
        toolName,
        sampleArgs,
        requiresConfirmation ? false : undefined
      );
      setTestToolResult(JSON.stringify(res, null, 2));
    } catch (err) {
      setTestToolResult(err instanceof Error ? err.message : 'Tool test failed.');
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Controls */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-[#0b1f3a] flex items-center gap-2">
            <Network className="w-5 h-5 text-[#1d4ed8]" />
            MCP Ecosystem Control Center
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Official Model Context Protocol connections, capability discovery, allowlists, and audit history.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-200 p-0.5 bg-slate-50">
            <button
              type="button"
              onClick={() => setSubView('servers')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                subView === 'servers' ? 'bg-[#0b1f3a] text-white' : 'text-slate-600 hover:text-[#0b1f3a]'
              }`}
            >
              Servers ({data?.summary.totalServers ?? 0})
            </button>
            <button
              type="button"
              onClick={() => setSubView('logs')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                subView === 'logs' ? 'bg-[#0b1f3a] text-white' : 'text-slate-600 hover:text-[#0b1f3a]'
              }`}
            >
              Usage & Audit
            </button>
          </div>
          <Button size="sm" variant="outline" onClick={() => void loadAll()} disabled={loading}>
            <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          <Button size="sm" onClick={() => setShowAddModal(true)}>
            <Plus className="w-3.5 h-3.5 mr-1.5" />
            Add Server
          </Button>
        </div>
      </div>

      {/* KPI Strip */}
      {data && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            {
              label: 'MCP Servers',
              value: `${data.summary.connectedServers} / ${data.summary.totalServers}`,
              sub: `${data.summary.disabledServers} disabled · ${data.summary.awaitingCredentials} awaiting key`,
            },
            {
              label: 'Discovered Tools',
              value: String(data.summary.totalTools),
              sub: `${data.summary.totalResources} resources · ${data.summary.totalPrompts} prompts`,
            },
            {
              label: 'Total MCP Calls',
              value: String(data.summary.totalCalls),
              sub: `${data.summary.totalErrors} errors / blocked`,
            },
            {
              label: 'Approved Hosts',
              value: String(data.allowlist.approvedHosts.length),
              sub: `${data.allowlist.allowedStdioKeys.length} local stdio key(s)`,
            },
          ].map((k) => (
            <div key={k.label} className="bg-white rounded-2xl border border-slate-200 p-4">
              <p className="text-xs text-slate-500">{k.label}</p>
              <p className="text-2xl font-mono font-bold tabular-nums text-[#0b1f3a] mt-1">{k.value}</p>
              <p className="text-[11px] text-slate-500 mt-1">{k.sub}</p>
            </div>
          ))}
        </div>
      )}

      {/* Server Cards */}
      {subView === 'servers' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {!data ? (
            <div className="col-span-2 bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
              Loading MCP server registry…
            </div>
          ) : (
            data.servers.map((srv) => {
              const isBusy = busyKey === srv.serverKey;
              return (
                <div
                  key={srv.serverKey}
                  className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-[#0b1f3a]">{srv.name}</p>
                        <p className="text-[11px] font-mono text-slate-400">{srv.serverKey}</p>
                      </div>
                      <span
                        className={`text-[11px] font-semibold px-2 py-0.5 rounded border whitespace-nowrap ${statusStyles(
                          srv.lastStatus
                        )}`}
                      >
                        {srv.lastStatus.replace(/_/g, ' ')}
                      </span>
                    </div>

                    <p className="text-xs text-slate-600 leading-relaxed">{srv.description}</p>

                    <div className="flex flex-wrap gap-2 text-[11px]">
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium">
                        Transport: {srv.transportType}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded font-medium flex items-center gap-1 ${
                          srv.authStatus === 'MISSING_CREDENTIALS'
                            ? 'bg-amber-50 text-amber-800 border border-amber-200'
                            : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        }`}
                      >
                        <KeyRound className="w-3 h-3" />
                        {srv.authEnvVar ? `${srv.authEnvVar}: ${srv.authStatus}` : 'No key required'}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 pt-1 text-center text-[11px]">
                      <div className="rounded-lg bg-slate-50 border border-slate-100 py-1.5">
                        <span className="font-mono font-bold text-[#0b1f3a] block">{srv.toolsCount}</span>
                        <span className="text-slate-500">Tools</span>
                      </div>
                      <div className="rounded-lg bg-slate-50 border border-slate-100 py-1.5">
                        <span className="font-mono font-bold text-[#0b1f3a] block">
                          {srv.resourcesCount + srv.promptsCount}
                        </span>
                        <span className="text-slate-500">Res / Prompts</span>
                      </div>
                      <div className="rounded-lg bg-slate-50 border border-slate-100 py-1.5">
                        <span className="font-mono font-bold text-[#0b1f3a] block">{srv.usage.totalCalls}</span>
                        <span className="text-slate-500">Calls ({srv.usage.errors} err)</span>
                      </div>
                    </div>

                    {srv.lastError && (
                      <div className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-[11px] text-amber-900 flex items-start gap-2">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        <span className="break-words">{srv.lastError}</span>
                      </div>
                    )}

                    <div className="text-[11px] text-slate-400 flex flex-wrap gap-x-3 gap-y-0.5">
                      <span>
                        Last connected:{' '}
                        {srv.lastConnectedAt ? new Date(srv.lastConnectedAt).toLocaleString('en-IN') : 'Never'}
                      </span>
                      <span>Timeout: {srv.timeoutMs}ms</span>
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-100">
                    {srv.enabled && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={isBusy}
                        onClick={() =>
                          void runServerAction(srv.serverKey, `Connected ${srv.name}`, () =>
                            apiClient.connectAdminMcpServer(srv.serverKey)
                          )
                        }
                      >
                        <Plug className="w-3 h-3 mr-1" />
                        {srv.connectedInMemory ? 'Reconnect' : 'Connect'}
                      </Button>
                    )}

                    {srv.connectedInMemory && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={isBusy}
                        onClick={() =>
                          setConfirmAction({
                            title: `Disconnect ${srv.name}?`,
                            message: 'Active sessions will close immediately. You can reconnect at any time.',
                            actionLabel: 'Disconnect',
                            onConfirm: () =>
                              runServerAction(srv.serverKey, `Disconnected ${srv.name}`, () =>
                                apiClient.disconnectAdminMcpServer(srv.serverKey)
                              ),
                          })
                        }
                      >
                        <Unplug className="w-3 h-3 mr-1" />
                        Disconnect
                      </Button>
                    )}

                    <Button
                      size="sm"
                      variant="outline"
                      disabled={isBusy}
                      onClick={() =>
                        void runServerAction(
                          srv.serverKey,
                          `${srv.enabled ? 'Disabled' : 'Enabled'} ${srv.name}`,
                          () => apiClient.toggleAdminMcpServer(srv.serverKey, !srv.enabled)
                        )
                      }
                    >
                      <Power className="w-3 h-3 mr-1" />
                      {srv.enabled ? 'Disable' : 'Enable'}
                    </Button>

                    <Button
                      size="sm"
                      variant="outline"
                      disabled={isBusy || !srv.enabled}
                      onClick={() =>
                        void runServerAction(srv.serverKey, `Tested ${srv.name}`, () =>
                          apiClient.testAdminMcpServer(srv.serverKey)
                        )
                      }
                    >
                      <Activity className="w-3 h-3 mr-1" />
                      Test
                    </Button>

                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setInspectServer(srv);
                        setTestToolResult(null);
                      }}
                    >
                      <Wrench className="w-3 h-3 mr-1" />
                      Inspect
                    </Button>

                    {!srv.isBuiltIn && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={isBusy}
                        onClick={() =>
                          setConfirmAction({
                            title: `Remove ${srv.name}?`,
                            message: 'This permanently removes this custom MCP server entry and its discovered metadata.',
                            actionLabel: 'Remove Server',
                            destructive: true,
                            onConfirm: () =>
                              runServerAction(srv.serverKey, `Removed ${srv.name}`, () =>
                                apiClient.deleteAdminMcpServer(srv.serverKey)
                              ),
                          })
                        }
                      >
                        <Trash2 className="w-3 h-3 mr-1 text-rose-600" />
                        Remove
                      </Button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Logs View */}
      {subView === 'logs' && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
            <h3 className="text-sm font-bold text-[#0b1f3a]">Recent MCP Tool & Connection Usage</h3>
            {!logs || logs.usage.length === 0 ? (
              <p className="text-xs text-slate-500">No MCP usage events logged yet.</p>
            ) : (
              <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
                {logs.usage.map((u) => (
                  <div key={u.id} className="py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <span className="font-mono font-semibold text-[#0b1f3a]">{u.serverKey}</span>
                      <span className="text-slate-400"> · </span>
                      <span className="font-medium text-slate-700">{u.toolName}</span>
                      <span className="text-slate-500 ml-2">({u.durationMs}ms{u.cacheHit ? ', cached' : ''})</span>
                      <p className="text-[11px] text-slate-500">{u.sanitizedSummary}</p>
                    </div>
                    <span className={`px-2 py-0.5 rounded border text-[10px] font-semibold ${statusStyles(u.status === 'ok' ? 'connected' : u.status)}`}>
                      {u.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
            <h3 className="text-sm font-bold text-[#0b1f3a]">Admin MCP Security Audit Trail</h3>
            {!logs || logs.audit.length === 0 ? (
              <p className="text-xs text-slate-500">No audit trail entries recorded yet.</p>
            ) : (
              <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
                {logs.audit.map((a) => (
                  <div key={a.id} className="py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <span className="font-semibold text-[#0b1f3a]">{a.action}</span>{' '}
                      <span className="font-mono text-slate-500">{a.serverKey}</span>
                      <p className="text-[11px] text-slate-600">{a.details}</p>
                    </div>
                    <div className="text-right">
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded ${
                          a.outcome === 'success'
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-rose-50 text-rose-700'
                        }`}
                      >
                        {a.outcome}
                      </span>
                      <p className="text-[10px] text-slate-400 mt-0.5">{a.actorEmail}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Inspect Server Drawer/Modal */}
      {inspectServer && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-2xl w-full max-h-[85vh] overflow-y-auto p-6 space-y-4 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-[#0b1f3a]">{inspectServer.name}</h3>
                <p className="text-xs font-mono text-slate-500">
                  {inspectServer.serverKey} · {inspectServer.transportType}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close inspector"
                onClick={() => setInspectServer(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <Wrench className="w-3.5 h-3.5" /> Discovered Tools ({inspectServer.tools.length})
              </h4>
              {inspectServer.tools.length === 0 ? (
                <p className="text-xs text-slate-500">Connect or refresh this server to discover tools.</p>
              ) : (
                <div className="space-y-2">
                  {inspectServer.tools.map((t) => (
                    <div key={t.toolName} className="rounded-xl border border-slate-200 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-mono font-bold text-[#0b1f3a]">{t.toolName}</p>
                        <p className="text-[11px] text-slate-600 mt-0.5">{t.description}</p>
                        <div className="flex gap-2 mt-1 text-[10px]">
                          {t.requiresAuth && (
                            <span className="px-1.5 py-0.5 rounded bg-sky-50 text-sky-700 font-semibold">
                              Requires sign-in
                            </span>
                          )}
                          {t.requiresConfirmation && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 font-semibold">
                              Confirmation required
                            </span>
                          )}
                        </div>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={!inspectServer.enabled}
                        onClick={() =>
                          void handleSafeToolTest(
                            inspectServer.serverKey,
                            t.toolName,
                            t.requiresConfirmation
                          )
                        }
                      >
                        <Play className="w-3 h-3 mr-1" /> Test
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <BookOpen className="w-3.5 h-3.5" /> Resources & Prompts ({inspectServer.resources.length})
              </h4>
              {inspectServer.resources.length === 0 ? (
                <p className="text-xs text-slate-500">No resources or prompts exposed on this server.</p>
              ) : (
                <div className="space-y-1.5">
                  {inspectServer.resources.map((r) => (
                    <div key={r.uri} className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-xs">
                      <span className="font-semibold text-[#0b1f3a]">{r.name}</span>{' '}
                      <span className="text-[10px] uppercase text-slate-400">({r.kind})</span>
                      <p className="font-mono text-[10px] text-slate-500">{r.uri}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {testToolResult && (
              <div className="space-y-1">
                <p className="text-xs font-semibold text-[#0b1f3a] flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> Latest Safe Tool Test Output
                </p>
                <pre className="rounded-xl bg-slate-900 text-slate-100 p-3 text-[11px] overflow-x-auto max-h-56">
                  {testToolResult}
                </pre>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Add Approved Server Modal */}
      {showAddModal && data && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={(e) => void handleAddServer(e)}
            className="bg-white rounded-2xl border border-slate-200 max-w-lg w-full p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-base font-bold text-[#0b1f3a]">Register Approved MCP Server</h3>
                <p className="text-xs text-slate-500">Only allowlisted HTTPS hosts and local stdio handlers are accepted.</p>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setShowAddModal(false)}
                className="p-1 rounded hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {formError && (
              <div className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700 flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                {formError}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span className="font-semibold text-slate-700">Server Key</span>
                <input
                  value={formKey}
                  onChange={(e) => setFormKey(e.target.value)}
                  placeholder="open-meteo-remote"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  required
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-slate-700">Display Name</span>
                <input
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="Open-Meteo Remote MCP"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  required
                />
              </label>
            </div>

            <label className="block space-y-1 text-xs">
              <span className="font-semibold text-slate-700">Description</span>
              <input
                value={formDesc}
                onChange={(e) => setFormDesc(e.target.value)}
                placeholder="Approved read-only MCP integration"
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              />
            </label>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span className="font-semibold text-slate-700">Transport</span>
                <select
                  value={formTransport}
                  onChange={(e) => setFormTransport(e.target.value as 'streamable_http' | 'stdio')}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                >
                  <option value="streamable_http">Streamable HTTP (HTTPS)</option>
                  <option value="stdio">Local Stdio (Allowlisted)</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-slate-700">Category</span>
                <select
                  value={formCategory}
                  onChange={(e) => setFormCategory(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                >
                  <option value="weather">weather</option>
                  <option value="places_maps">places_maps</option>
                  <option value="youtube">youtube</option>
                  <option value="knowledge">knowledge</option>
                  <option value="currency">currency</option>
                  <option value="transport">transport</option>
                </select>
              </label>
            </div>

            {formTransport === 'streamable_http' ? (
              <label className="block space-y-1 text-xs">
                <span className="font-semibold text-slate-700">Approved HTTPS Endpoint URL</span>
                <input
                  value={formEndpoint}
                  onChange={(e) => setFormEndpoint(e.target.value)}
                  placeholder={`https://${data.allowlist.approvedHosts[0] ?? 'mcp.open-meteo.com'}/mcp`}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono"
                  required
                />
                <span className="text-[11px] text-slate-400 block">
                  Allowed hosts: {data.allowlist.approvedHosts.join(', ')}
                </span>
              </label>
            ) : (
              <label className="block space-y-1 text-xs">
                <span className="font-semibold text-slate-700">Allowlisted Local Stdio Handler</span>
                <select
                  value={formStdioKey}
                  onChange={(e) => setFormStdioKey(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                >
                  {data.allowlist.allowedStdioKeys.map((k) => (
                    <option key={k.key} value={k.key}>
                      {k.label} ({k.key})
                    </option>
                  ))}
                </select>
              </label>
            )}

            <label className="block space-y-1 text-xs">
              <span className="font-semibold text-slate-700">Server Secret Name (optional, never paste values)</span>
              <select
                value={formAuthEnv}
                onChange={(e) => setFormAuthEnv(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-mono"
              >
                <option value="">None (no key required)</option>
                {data.allowlist.allowedAuthEnvVars.map((envName) => (
                  <option key={envName} value={envName}>
                    {envName}
                  </option>
                ))}
              </select>
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setShowAddModal(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm">
                Register Server
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* Confirmation Modal */}
      {confirmAction && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-sm w-full p-5 space-y-4 shadow-xl">
            <h3 className="text-base font-bold text-[#0b1f3a]">{confirmAction.title}</h3>
            <p className="text-xs text-slate-600">{confirmAction.message}</p>
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setConfirmAction(null)}>
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={async () => {
                  const fn = confirmAction.onConfirm;
                  setConfirmAction(null);
                  await fn();
                }}
              >
                {confirmAction.actionLabel}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
