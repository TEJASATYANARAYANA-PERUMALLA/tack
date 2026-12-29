import React, { useState, useEffect } from 'react';
import { apiClient } from '../services/apiClient';
import {
  BarChart3,
  Ticket,
  Users,
  PlugZap,
  CreditCard,
  LifeBuoy,
  ScrollText,
  Film,
  ShieldCheck,
  Network,
  BookOpen,
  Sparkles,
  Globe2,
  Smartphone,
  ShieldAlert,
} from 'lucide-react';
import {
  ADMIN_PROVIDERS,
  ADMIN_TICKETS,
  ADMIN_USERS,
  ADMIN_AUDIT_LOGS,
  INITIAL_PAYMENTS,
} from '../data/demoData';
import { useApp } from '../context/AppContext';
import { formatINR } from '../utils/calculations';
import { Button } from '../components/ui/Button';
import { AdminOverviewPanel } from '../components/admin/AdminOverviewPanel';
import { McpManagementPanel } from '../components/admin/McpManagementPanel';
import { RagManagementPanel } from '../components/admin/RagManagementPanel';
import { AiIntelligenceAdminPanel } from '../components/admin/AiIntelligenceAdminPanel';
import { PaymentsBookingsAdminPanel } from '../components/admin/PaymentsBookingsAdminPanel';
import { GeospatialAdminPanel } from '../components/admin/GeospatialAdminPanel';
import { CompanionAdminPanel } from '../components/admin/CompanionAdminPanel';
import { CommunityModerationPanel } from '../components/admin/CommunityModerationPanel';

type AdminTab = 'overview' | 'security' | 'ai' | 'maps' | 'companion' | 'moderation' | 'mcp' | 'rag' | 'bookings' | 'users' | 'providers' | 'media' | 'payments' | 'tickets' | 'audit';

const ADMIN_TABS: Array<{ id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'overview', label: 'Overview Analytics', icon: BarChart3 },
  { id: 'security', label: 'Security & Health', icon: ShieldCheck },
  { id: 'ai', label: 'AI Intelligence', icon: Sparkles },
  { id: 'maps', label: 'Maps & Geospatial', icon: Globe2 },
  { id: 'companion', label: 'Travel Companion', icon: Smartphone },
  { id: 'moderation', label: 'Community & Moderation', icon: ShieldAlert },
  { id: 'mcp', label: 'MCP Ecosystem', icon: Network },
  { id: 'rag', label: 'RAG Knowledge', icon: BookOpen },
  { id: 'bookings', label: 'Bookings', icon: Ticket },
  { id: 'users', label: 'Users & Roles', icon: Users },
  { id: 'providers', label: 'Providers & APIs', icon: PlugZap },
  { id: 'media', label: 'Video & Map Settings', icon: Film },
  { id: 'payments', label: 'Payments & Refunds', icon: CreditCard },
  { id: 'tickets', label: 'Support Tickets', icon: LifeBuoy },
  { id: 'audit', label: 'Audit Logs', icon: ScrollText },
];

export function AdminPage() {
  const { user, isFirebaseAuthenticated, bookings, showToast } = useApp();
  const [tab, setTab] = useState<AdminTab>('overview');
  const [tickets, setTickets] = useState(ADMIN_TICKETS);
  const [payments, setPayments] = useState(INITIAL_PAYMENTS);
  const [liveProviders, setLiveProviders] = useState<
    Array<(typeof ADMIN_PROVIDERS)[number] & {
      configured?: boolean;
      requiresApproval?: boolean;
      envVarNames?: readonly string[];
      setupHint?: string;
    }>
  >(ADMIN_PROVIDERS);
  const [coreServices, setCoreServices] = useState<{
    aiConfigured: boolean;
    voiceConfigured: boolean;
    paymentsConfigured: boolean;
    freeMapsActive: boolean;
    exchangeRateMode: string;
  } | null>(null);
  const [adminBookings, setAdminBookings] = useState(bookings);
  const [adminUsers, setAdminUsers] = useState(ADMIN_USERS);
  const [auditEntries, setAuditEntries] = useState(ADMIN_AUDIT_LOGS);
  const [mediaStatus, setMediaStatus] = useState<{
    providers: Array<{ providerCode: string; providerName: string; category: string; status: string; lastErrorCode: string | null; lastErrorMessage: string | null; cacheTtlHours: number; lastCheckedAt: string | null }>;
    usageSummary: Array<{ providerCode: string; totalCalls: number; cacheHits: number; errors: number }>;
  } | null>(null);
  const [mediaTestMsg, setMediaTestMsg] = useState<string | null>(null);
  const [secDashboard, setSecDashboard] = useState<Awaited<ReturnType<typeof apiClient.getSecurityDashboard>> | null>(null);
  const [adminOps, setAdminOps] = useState<Awaited<ReturnType<typeof apiClient.getAdminOperations>> | null>(null);

  const isRealAdmin = isFirebaseAuthenticated && (user?.canonicalRole === 'ADMIN' || user?.role === 'admin');
  const canManageRoles = isRealAdmin && (!user?.permissions || user.permissions.includes('users:manage_roles') || user.permissions.includes('admin:all'));

  useEffect(() => {
    if (tab !== 'media' || !isRealAdmin) return;
    void apiClient
      .getAdminMediaProviders()
      .then((res) => setMediaStatus({ providers: res.providers, usageSummary: res.usageSummary }))
      .catch(() => setMediaStatus(null));
  }, [tab, isRealAdmin]);

  useEffect(() => {
    if (tab !== 'security' || !isRealAdmin) return;
    void apiClient
      .getSecurityDashboard()
      .then(setSecDashboard)
      .catch(() => setSecDashboard(null));
    void apiClient
      .getAdminOperations()
      .then(setAdminOps)
      .catch(() => setAdminOps(null));
  }, [tab, isRealAdmin]);

  useEffect(() => {
    setAdminBookings(bookings);
  }, [bookings]);

  useEffect(() => {
    void apiClient
      .getProvidersStatus()
      .then((res) => {
        setCoreServices({
          aiConfigured: Boolean(res.aiConfigured),
          voiceConfigured: Boolean(res.voiceConfigured),
          paymentsConfigured: Boolean(res.paymentsConfigured),
          freeMapsActive: res.freeMapsActive !== false,
          exchangeRateMode: res.exchangeRateMode ?? 'open_feed_with_reference_fallback',
        });
        if (res.providers.length > 0) {
          setLiveProviders(
            res.providers.map((p) => ({
              id: p.id,
              name: p.name,
              category: p.category as (typeof ADMIN_PROVIDERS)[number]['category'],
              status: p.status,
              latencyLabel: p.mode,
              uptimePct: p.configured ? 99.9 : 0,
              bookingsCount: 0,
              lastSynced: p.configured
                ? 'Configured'
                : p.requiresApproval
                ? 'Partner approval required'
                : 'Optional — not connected',
              configured: p.configured,
              requiresApproval: p.requiresApproval,
              envVarNames: p.envVarNames,
              setupHint: p.setupHint,
            }))
          );
        }
      })
      .catch(() => {
        // Keep demo dataset visible when previewing without backend
      });
  }, []);

  useEffect(() => {
    if (!isFirebaseAuthenticated || user?.role !== 'admin') return;
    void Promise.all([
      apiClient.getAdminBookings().catch(() => null),
      apiClient.getAdminUsers().catch(() => null),
      apiClient.getAdminPayments().catch(() => null),
      apiClient.getAdminTickets().catch(() => null),
      apiClient.getAdminAuditLogs().catch(() => null),
    ]).then(([bkRes, usrRes, payRes, tkRes, logRes]) => {
      if (bkRes && bkRes.bookings.length > 0) setAdminBookings(bkRes.bookings);
      if (usrRes && usrRes.users.length > 0) {
        setAdminUsers(
          usrRes.users.map((u) => ({
            id: u.id,
            name: u.name,
            email: u.email,
            city: u.city || 'India',
            trips: 0,
            status: u.role === 'admin' ? 'Admin' : 'Active',
            totalSpentINR: 0,
            joined: u.memberSince || '—',
          }))
        );
      }
      if (payRes && payRes.payments.length > 0) setPayments(payRes.payments);
      if (tkRes && tkRes.tickets.length > 0) setTickets(tkRes.tickets);
      if (logRes && logRes.logs.length > 0) setAuditEntries(logRes.logs);
    });
  }, [isFirebaseAuthenticated, user?.role]);

  const resolveTicket = (id: string) => {
    setTickets((prev) => prev.map((t) => (t.id === id ? { ...t, status: 'Resolved' } : t)));
    if (isFirebaseAuthenticated && user?.role === 'admin' && /^[0-9a-f-]{36}$/i.test(id)) {
      void apiClient.updateAdminTicket(id, 'Resolved').catch(() => {});
      showToast('Ticket marked Resolved.', 'success');
      return;
    }
    showToast('Demo ticket marked Resolved locally.', 'success');
  };

  const refundPayment = (id: string) => {
    setPayments((prev) => prev.map((p) => (p.id === id ? { ...p, status: 'Refunded' } : p)));
    if (isFirebaseAuthenticated && user?.role === 'admin' && /^[0-9a-f-]{36}$/i.test(id)) {
      void apiClient.refundAdminPayment(id).catch(() => {});
      showToast('Refund initiated.', 'info');
      return;
    }
    showToast('Demo payment marked Refunded locally.', 'info');
  };

  return (
    <div className="bg-[#f7f9fc] min-h-screen pb-20">
      <div className="bg-[#0b1f3a] text-white py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-xs text-sky-200 font-medium">
              {isRealAdmin
                ? 'Live PostgreSQL Operations · RBAC Authenticated'
                : 'Admin Operations · Sign in as ADMIN for live database metrics'}
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight mt-0.5">YatraSaathi AI Operations Console</h1>
          </div>
          <span className="text-xs text-slate-200 border border-white/20 rounded-lg px-3 py-1.5 self-start sm:self-auto">
            {isRealAdmin ? 'Live Database Connected' : 'Admin Access Required'}
          </span>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        <aside className="lg:col-span-3">
          <nav className="bg-white rounded-2xl border border-slate-200 p-2 flex lg:flex-col gap-1 overflow-x-auto no-scrollbar">
            {ADMIN_TABS.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  tab === id ? 'bg-[#0b1f3a] text-white' : 'text-slate-600 hover:bg-slate-50 hover:text-[#0b1f3a]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {label}
              </button>
            ))}
          </nav>
        </aside>

        <div className="lg:col-span-9 space-y-6">
          {tab === 'overview' && (
            <AdminOverviewPanel
              isRealAdmin={isRealAdmin}
              onOpenTab={(nextTab) => setTab(nextTab)}
            />
          )}

          {tab === 'security' && (
            <div className="space-y-5">
              {!isRealAdmin ? (
                <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-2">
                  <h2 className="text-lg font-bold text-[#0b1f3a] flex items-center gap-2">
                    <ShieldCheck className="w-5 h-5 text-[#1d4ed8]" /> Administrator Access Required
                  </h2>
                  <p className="text-sm text-slate-600">
                    Security health metrics, secret presence flags, payment verification logs, and recent security events are enforced server-side and restricted to authenticated <strong>ADMIN</strong> accounts.
                  </p>
                </div>
              ) : !secDashboard ? (
                <div className="bg-white rounded-2xl border border-slate-200 p-6 text-sm text-slate-500">
                  Loading live security &amp; database health snapshot…
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                    {[
                      {
                        label: 'PostgreSQL Health',
                        value: secDashboard.database.healthy ? 'Healthy' : 'Degraded',
                        sub: `${secDashboard.database.latencyMs}ms · ${secDashboard.database.tableCount} tables`,
                      },
                      {
                        label: 'Failed Auth (24h)',
                        value: String(secDashboard.authAndSecurity24h.failedAuthCount),
                        sub: `${secDashboard.authAndSecurity24h.permissionDeniedCount} permission denials`,
                      },
                      {
                        label: 'Webhook Alerts (24h)',
                        value: String(
                          secDashboard.authAndSecurity24h.webhookSignatureFailures +
                            secDashboard.authAndSecurity24h.paymentAmountMismatches
                        ),
                        sub: `${secDashboard.authAndSecurity24h.webhookReplaysIgnored} replays blocked`,
                      },
                      {
                        label: 'RLS Enabled Tables',
                        value: String(secDashboard.database.rlsEnabledTables),
                        sub: `${secDashboard.database.foreignKeyCount} FKs · ${secDashboard.database.indexCount} indexes`,
                      },
                    ].map((card) => (
                      <div key={card.label} className="bg-white rounded-2xl border border-slate-200 p-4">
                        <p className="text-xs text-slate-500">{card.label}</p>
                        <p className="text-xl font-mono font-bold tabular-nums text-[#0b1f3a] mt-1">{card.value}</p>
                        <p className="text-[11px] text-slate-500 mt-1">{card.sub}</p>
                      </div>
                    ))}
                  </div>

                  <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                    <h3 className="text-base font-bold text-[#0b1f3a]">Environment Secret Configuration (Names Only)</h3>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                      {Object.entries(secDashboard.secretPresence).map(([name, isSet]) => (
                        <div
                          key={name}
                          className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-slate-200 bg-slate-50"
                        >
                          <span className="font-mono text-[11px] text-[#0b1f3a] truncate">{name}</span>
                          <span className={`font-semibold ${isSet ? 'text-emerald-700' : 'text-amber-700'}`}>
                            {isSet ? 'SET' : 'MISSING'}
                          </span>
                        </div>
                      ))}
                    </div>
                    <p className="text-xs text-slate-500 pt-1">{secDashboard.database.backupNote}</p>
                  </div>

                  <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                    <h3 className="text-base font-bold text-[#0b1f3a]">Recent Security Events</h3>
                    {secDashboard.recentSecurityEvents.length === 0 ? (
                      <p className="text-xs text-slate-500">No security events recorded yet.</p>
                    ) : (
                      <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
                        {secDashboard.recentSecurityEvents.map((ev) => (
                          <div key={ev.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div>
                              <span className="font-semibold text-[#0b1f3a]">{ev.eventType}</span>{' '}
                              <span className="text-slate-500">({ev.severity} · {ev.outcome})</span>
                              {ev.routePath && <p className="text-[11px] text-slate-500 font-mono">{ev.routePath}</p>}
                            </div>
                            <span className="font-mono text-[11px] text-slate-500">
                              {new Date(ev.createdAt).toLocaleString('en-IN')}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {adminOps && (
                    <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-base font-bold text-[#0b1f3a]">AI Security, Usage & Operations (24h)</h3>
                        <span className="text-xs font-medium text-slate-600">
                          Open Content Reports: <strong className="text-[#0b1f3a]">{adminOps.openContentReports}</strong>
                        </span>
                      </div>
                      {adminOps.aiUsage24h.length === 0 ? (
                        <p className="text-xs text-slate-500">No AI requests logged in the last 24 hours.</p>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                          {adminOps.aiUsage24h.map((row, idx) => (
                            <div key={idx} className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs">
                              <p className="font-semibold text-[#0b1f3a]">
                                {row.feature} · {row.status}
                              </p>
                              <p className="text-slate-600 mt-1">
                                Calls: <strong>{row.count}</strong> · Avg latency: <strong>{row.avgLatencyMs} ms</strong>
                              </p>
                            </div>
                          ))}
                        </div>
                      )}
                      {adminOps.recentJobs.length > 0 && (
                        <div className="pt-2 border-t border-slate-100 space-y-1.5">
                          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Background Jobs</p>
                          {adminOps.recentJobs.slice(0, 5).map((job) => (
                            <div key={job.id} className="flex items-center justify-between text-xs py-1">
                              <span className="font-medium text-[#0b1f3a]">{job.jobName}</span>
                              <span className="text-slate-600">{job.status} · {job.itemsProcessed} items</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {tab === 'ai' && (
            <AiIntelligenceAdminPanel isRealAdmin={isRealAdmin} showToast={showToast} />
          )}

          {tab === 'maps' && (
            <GeospatialAdminPanel isRealAdmin={isRealAdmin} showToast={showToast} />
          )}

          {tab === 'companion' && (
            <CompanionAdminPanel isRealAdmin={isRealAdmin} showToast={showToast} />
          )}

          {tab === 'moderation' && (
            <CommunityModerationPanel isRealAdmin={isRealAdmin} showToast={showToast} />
          )}

          {tab === 'mcp' && (
            <McpManagementPanel isRealAdmin={isRealAdmin} showToast={showToast} />
          )}

          {tab === 'rag' && (
            <RagManagementPanel isRealAdmin={isRealAdmin} showToast={showToast} />
          )}

          {tab === 'bookings' && (
            <div className="bg-white rounded-2xl border border-slate-200 p-6 overflow-x-auto">
              <h2 className="text-lg font-bold text-[#0b1f3a] mb-4">Booking Management (Demo Session)</h2>
              <table className="w-full text-sm text-left">
                <thead>
                  <tr className="border-b border-slate-200 text-xs text-slate-500">
                    <th className="py-2.5 pr-4 font-medium">Reference</th>
                    <th className="py-2.5 pr-4 font-medium">Customer</th>
                    <th className="py-2.5 pr-4 font-medium">Booking</th>
                    <th className="py-2.5 pr-4 font-medium">Status</th>
                    <th className="py-2.5 font-medium text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {adminBookings.map((b) => (
                    <tr key={b.id}>
                      <td className="py-3 pr-4 font-mono text-xs">{b.reference}</td>
                      <td className="py-3 pr-4 text-slate-700">{b.customerName}</td>
                      <td className="py-3 pr-4">
                        <p className="font-medium text-[#0b1f3a]">{b.title}</p>
                        <p className="text-xs text-slate-500">{b.type} · {b.provider}</p>
                      </td>
                      <td className="py-3 pr-4 text-xs font-medium">{b.status}</td>
                      <td className="py-3 text-right font-mono tabular-nums font-semibold">{formatINR(b.totalAmountINR)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'users' && (
            <div className="bg-white rounded-2xl border border-slate-200 p-6 overflow-x-auto">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <div>
                  <h2 className="text-lg font-bold text-[#0b1f3a]">
                    {isRealAdmin ? 'User Directory & Role Management' : 'User Directory (Sample Preview)'}
                  </h2>
                  <p className="text-xs text-slate-500">
                    Roles are enforced server-side (USER, SUPPORT, CONTENT_MANAGER, ADMIN).
                  </p>
                </div>
              </div>
              <table className="w-full text-sm text-left">
                <thead>
                  <tr className="border-b border-slate-200 text-xs text-slate-500">
                    <th className="py-2.5 pr-4 font-medium">Traveler</th>
                    <th className="py-2.5 pr-4 font-medium">City</th>
                    <th className="py-2.5 pr-4 font-medium">Role</th>
                    <th className="py-2.5 font-medium text-right">Joined</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {adminUsers.map((u) => {
                    const currentCanonical =
                      u.status.toUpperCase() === 'ADMIN'
                        ? 'ADMIN'
                        : u.status.toUpperCase() === 'SUPPORT'
                        ? 'SUPPORT'
                        : u.status.toUpperCase() === 'CONTENT_MANAGER'
                        ? 'CONTENT_MANAGER'
                        : 'USER';
                    return (
                      <tr key={u.id}>
                        <td className="py-3 pr-4">
                          <p className="font-medium text-[#0b1f3a]">{u.name}</p>
                          <p className="text-xs text-slate-500">{u.email}</p>
                        </td>
                        <td className="py-3 pr-4 text-slate-600">{u.city}</td>
                        <td className="py-3 pr-4 text-xs font-medium text-slate-700">
                          {canManageRoles && /^[0-9a-f-]{36}$/i.test(u.id) ? (
                            <select
                              aria-label={`Role for ${u.name}`}
                              defaultValue={currentCanonical}
                              onChange={async (e) => {
                                const nextRole = e.target.value as 'USER' | 'ADMIN' | 'SUPPORT' | 'CONTENT_MANAGER';
                                try {
                                  await apiClient.updateAdminUserRole(u.id, nextRole);
                                  setAdminUsers((prev) =>
                                    prev.map((row) => (row.id === u.id ? { ...row, status: nextRole } : row))
                                  );
                                  showToast(`Updated ${u.name}'s role to ${nextRole}.`, 'success');
                                } catch (err) {
                                  showToast(err instanceof Error ? err.message : 'Role update failed.', 'error');
                                }
                              }}
                              className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-[#0b1f3a]"
                            >
                              <option value="USER">USER</option>
                              <option value="SUPPORT">SUPPORT</option>
                              <option value="CONTENT_MANAGER">CONTENT_MANAGER</option>
                              <option value="ADMIN">ADMIN</option>
                            </select>
                          ) : (
                            u.status
                          )}
                        </td>
                        <td className="py-3 text-right font-mono tabular-nums text-xs text-slate-600">{u.joined}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'providers' && (
            <div className="space-y-5">
              <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
                <div>
                  <h2 className="text-lg font-bold text-[#0b1f3a]">Core &amp; Zero-Cost Services</h2>
                  <p className="text-xs text-slate-500">
                    YatraSaathi AI runs normally with only core credentials configured. Secrets remain server-side and are never revealed after saving.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/60 space-y-1">
                    <p className="text-xs font-bold text-[#0b1f3a]">Gemini AI &amp; Live Voice</p>
                    <p className={`text-xs font-semibold ${coreServices?.aiConfigured ? 'text-emerald-700' : 'text-amber-700'}`}>
                      {coreServices?.aiConfigured ? 'Configured' : 'Missing GEMINI_API_KEY'}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Voice: {coreServices?.voiceConfigured ? 'gemini-4-live ready' : 'Not configured'}
                    </p>
                  </div>
                  <div className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50/50 space-y-1">
                    <p className="text-xs font-bold text-[#0b1f3a]">3D Globe &amp; City Maps</p>
                    <p className="text-xs font-semibold text-emerald-700">Active (No Key Required)</p>
                    <p className="text-[11px] text-slate-500">MapLibre GL JS + OpenFreeMap + OSM</p>
                  </div>
                  <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/60 space-y-1">
                    <p className="text-xs font-bold text-[#0b1f3a]">Currency Exchange Rates</p>
                    <p className="text-xs font-semibold text-emerald-700">
                      {coreServices?.exchangeRateMode === 'live_api_key' ? 'Live API Key Active' : 'Open Feed + Reference Fallback'}
                    </p>
                    <p className="text-[11px] text-slate-500">EXCHANGE_RATE_API_KEY optional</p>
                  </div>
                  <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/60 space-y-1">
                    <p className="text-xs font-bold text-[#0b1f3a]">Payments (Razorpay)</p>
                    <p className={`text-xs font-semibold ${coreServices?.paymentsConfigured ? 'text-emerald-700' : 'text-slate-600'}`}>
                      {coreServices?.paymentsConfigured ? 'Configured' : 'Optional — Not Connected'}
                    </p>
                    <p className="text-[11px] text-slate-500">Only needed to accept live payments</p>
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
                <div>
                  <h2 className="text-lg font-bold text-[#0b1f3a]">Optional External Travel &amp; Map Providers</h2>
                  <p className="text-xs text-slate-500">
                    Unconfigured providers never block startup, never send requests with empty/placeholder keys, and never invent live inventory or pricing.
                  </p>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {liveProviders.map((pv) => (
                    <div key={pv.id} className="p-4 rounded-xl border border-slate-200 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-bold text-[#0b1f3a]">{pv.name}</p>
                          <p className="text-xs text-slate-500">{pv.category}</p>
                        </div>
                        <span
                          className={`text-xs font-semibold shrink-0 ${
                            pv.configured
                              ? 'text-emerald-700'
                              : pv.requiresApproval
                              ? 'text-amber-700'
                              : 'text-slate-600'
                          }`}
                        >
                          {pv.configured
                            ? 'Configured'
                            : pv.requiresApproval
                            ? 'Requires Approval'
                            : 'Not Connected'}
                        </span>
                      </div>
                      {pv.envVarNames && pv.envVarNames.length > 0 && (
                        <p className="text-[11px] text-slate-600 font-mono break-all">
                          {pv.envVarNames.join(' · ')}
                        </p>
                      )}
                      <p className="text-xs text-slate-600">
                        {pv.setupHint || pv.lastSynced}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'media' && (
            <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-[#0b1f3a]">Video &amp; Map API Settings</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Explicit provider connection states, cache expiry controls, and usage telemetry (secrets are never exposed).
                  </p>
                </div>
                {isFirebaseAuthenticated && user?.role === 'admin' && (
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={async () => {
                        try {
                          const r = await apiClient.testAdminVideoProvider('youtube');
                          setMediaTestMsg(`YouTube: ${r.status} — ${r.message}`);
                        } catch {
                          setMediaTestMsg('YouTube test request failed.');
                        }
                      }}
                    >
                      Test YouTube
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={async () => {
                        try {
                          const r = await apiClient.testAdminVideoProvider('wikimedia');
                          setMediaTestMsg(`Wikimedia: ${r.status} — ${r.message}`);
                        } catch {
                          setMediaTestMsg('Wikimedia test request failed.');
                        }
                      }}
                    >
                      Test Wikimedia
                    </Button>
                  </div>
                )}
              </div>

              {mediaTestMsg && (
                <div className="rounded-xl bg-slate-50 border border-slate-200 px-4 py-2.5 text-xs font-medium text-slate-800">
                  {mediaTestMsg}
                </div>
              )}

              {!mediaStatus ? (
                <p className="text-xs text-slate-600">
                  Sign in with an administrator account to inspect live video/maps provider logs and update cache TTL settings.
                </p>
              ) : (
                <div className="grid sm:grid-cols-2 gap-4">
                  {mediaStatus.providers.map((mp) => {
                    const usage = mediaStatus.usageSummary.find((u) => u.providerCode === mp.providerCode);
                    return (
                      <div key={mp.providerCode} className="rounded-xl border border-slate-200 p-4 space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-sm font-bold text-[#0b1f3a]">{mp.providerName}</p>
                            <p className="text-[11px] text-slate-500 uppercase">{mp.category}</p>
                          </div>
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-800 border border-slate-200">
                            {mp.status}
                          </span>
                        </div>
                        <div className="text-xs text-slate-600 flex flex-wrap gap-3">
                          <span>Calls: <strong>{usage?.totalCalls ?? 0}</strong></span>
                          <span>Cache hits: <strong>{usage?.cacheHits ?? 0}</strong></span>
                          <span>Errors: <strong>{usage?.errors ?? 0}</strong></span>
                        </div>
                        <div className="flex items-center gap-2 pt-1">
                          <label className="text-[11px] text-slate-500">Cache TTL (hrs):</label>
                          <input
                            type="number"
                            min={1}
                            max={720}
                            defaultValue={mp.cacheTtlHours}
                            onBlur={async (e) => {
                              const val = Math.min(720, Math.max(1, Math.floor(Number(e.target.value) || 24)));
                              try {
                                await apiClient.updateAdminMediaSettings(mp.providerCode, val);
                                showToast(`Updated ${mp.providerCode} cache TTL to ${val}h`, 'success');
                              } catch {
                                showToast('Failed to update cache TTL', 'error');
                              }
                            }}
                            className="w-20 px-2 py-1 text-xs rounded border border-slate-200"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {tab === 'payments' && <PaymentsBookingsAdminPanel />}

          {tab === 'tickets' && (
            <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
              <h2 className="text-lg font-bold text-[#0b1f3a]">Support Tickets (Demo Queue)</h2>
              {tickets.map((tk) => (
                <div key={tk.id} className="p-4 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="text-xs text-slate-500 font-mono">
                      {tk.ticketCode} · {tk.category} · Priority: {tk.priority} · {tk.updatedAt}
                    </p>
                    <p className="text-sm font-bold text-[#0b1f3a] mt-0.5">{tk.subject}</p>
                    <p className="text-xs text-slate-600">Submitted by {tk.customerName} · Status: {tk.status}</p>
                  </div>
                  {tk.status !== 'Resolved' && (
                    <Button size="sm" variant="outline" onClick={() => resolveTicket(tk.id)}>
                      Resolve Demo
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}

          {tab === 'audit' && (
            <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
              <h2 className="text-lg font-bold text-[#0b1f3a]">Audit Log (Sample Events)</h2>
              <div className="divide-y divide-slate-100">
                {auditEntries.map((log) => (
                  <div key={log.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm">
                    <div>
                      <p className="font-semibold text-[#0b1f3a]">{log.action} <span className="text-xs font-normal text-slate-500">· {log.module}</span></p>
                      <p className="text-xs text-slate-600">{log.details}</p>
                    </div>
                    <p className="text-xs font-mono text-slate-500 whitespace-nowrap">{log.timestamp} · {log.actor}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
