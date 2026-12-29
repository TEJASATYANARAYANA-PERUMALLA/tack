import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  Bell,
  BellOff,
  CheckCircle2,
  Clock,
  CloudRain,
  Compass,
  RefreshCw,
  ShieldCheck,
  Thermometer,
  Wind,
  Droplets,
  AlertTriangle,
  CalendarClock,
} from 'lucide-react';
import { apiClient } from '../../services/apiClient';
import { Button } from '../ui/Button';
import {
  formatDueDeltaLabel,
  formatLiveCountdown,
  stageLabel,
  urgencyBadgeClasses,
} from './reminderTime';

export type CompanionSummaryData = Awaited<ReturnType<typeof apiClient.getCompanionSummary>>;

interface LiveCompanionDashboardProps {
  isAuthenticated: boolean;
  summary: CompanionSummaryData | null;
  summaryLoading: boolean;
  streamStatus: 'connected' | 'reconnecting' | 'disconnected';
  lastSyncedAt: string | null;
  nowMs: number;
  notifPermission: NotificationPermission | 'unsupported';
  onRequestNotifPermission: () => void;
  onRefresh: () => void;
  onJumpTab: (tab: 'camera' | 'translator' | 'reminders' | 'checklists') => void;
  onReminderAction: (id: string, action: 'snooze-15m' | 'snooze-2h' | 'complete') => void;
}

const PULSE_HUBS = [
  { key: 'singapore', name: 'Singapore', lat: 1.3521, lng: 103.8198 },
  { key: 'tokyo', name: 'Tokyo', lat: 35.6762, lng: 139.6503 },
  { key: 'goa', name: 'Goa', lat: 15.2993, lng: 74.124 },
  { key: 'delhi', name: 'New Delhi', lat: 28.6139, lng: 77.209 },
  { key: 'paris', name: 'Paris', lat: 48.8566, lng: 2.3522 },
];

export function LiveCompanionDashboard({
  isAuthenticated,
  summary,
  summaryLoading,
  streamStatus,
  lastSyncedAt,
  nowMs,
  notifPermission,
  onRequestNotifPermission,
  onRefresh,
  onJumpTab,
  onReminderAction,
}: LiveCompanionDashboardProps) {
  const [pulseHub, setPulseHub] = useState(PULSE_HUBS[0]);
  const [pulseLoading, setPulseLoading] = useState(false);
  const [pulseError, setPulseError] = useState<string | null>(null);
  const [pulseWeather, setPulseWeather] = useState<Awaited<
    ReturnType<typeof apiClient.getMapWeatherOverlay>
  > | null>(null);

  useEffect(() => {
    let active = true;
    const loadPulse = async () => {
      setPulseLoading(true);
      setPulseError(null);
      try {
        const res = await apiClient.getMapWeatherOverlay(pulseHub.lat, pulseHub.lng, pulseHub.name);
        if (active) setPulseWeather(res);
      } catch {
        if (active) {
          setPulseWeather(null);
          setPulseError('Live weather feed unavailable right now.');
        }
      } finally {
        if (active) setPulseLoading(false);
      }
    };
    void loadPulse();
    return () => {
      active = false;
    };
  }, [pulseHub]);

  const upcomingTrip = summary?.upcomingTrip ?? null;
  const startMs = upcomingTrip?.startDate ? Date.parse(upcomingTrip.startDate) : NaN;
  const liveCountdownMs =
    Number.isFinite(startMs) && startMs > nowMs ? startMs - nowMs : null;

  const syncBadgeClass =
    streamStatus === 'connected'
      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
      : streamStatus === 'reconnecting'
      ? 'bg-amber-50 text-amber-800 border-amber-200'
      : 'bg-slate-100 text-slate-600 border-slate-200';

  const syncBadgeLabel =
    streamStatus === 'connected'
      ? 'Live Stream Active'
      : streamStatus === 'reconnecting'
      ? 'Syncing Stream...'
      : 'Stream Offline';

  return (
    <div className="space-y-6">
      {isAuthenticated ? (
        <>
          {/* Live Sync Header Bar */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-[#0b1f3a] flex items-center gap-2">
                  <Activity className="w-5 h-5 text-[#1d4ed8]" /> Live Trip Metrics
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Real-time server-pushed snapshot from Cloud SQL trips, documents, checklists, and reminders.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                <span className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-lg border ${syncBadgeClass}`}>
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      streamStatus === 'connected'
                        ? 'bg-emerald-500'
                        : streamStatus === 'reconnecting'
                        ? 'bg-amber-500 animate-pulse'
                        : 'bg-slate-400'
                    }`}
                  />
                  {syncBadgeLabel}
                </span>
                {lastSyncedAt && (
                  <span className="text-[11px] text-slate-400 font-mono">
                    {new Date(lastSyncedAt).toLocaleTimeString()}
                  </span>
                )}
                <button
                  type="button"
                  onClick={onRefresh}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#1d4ed8] border border-blue-200 bg-blue-50 hover:bg-blue-100 rounded-lg px-2.5 py-1 cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" /> Sync Now
                </button>
              </div>
            </div>

            {summaryLoading && !summary ? (
              <p className="text-sm text-slate-500">Connecting to live trip metrics...</p>
            ) : summary ? (
              <>
                {/* Active Trip Hero + Ticking Countdown */}
                {upcomingTrip ? (
                  <div className="rounded-2xl bg-[#0b1f3a] text-white p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] font-semibold uppercase tracking-wide text-sky-200">
                          {stageLabel(summary.travelerStage)}
                        </span>
                        <span className="text-[11px] text-slate-300 border border-white/20 rounded-md px-2 py-0.5">
                          {upcomingTrip.status}
                        </span>
                      </div>
                      <h3 className="text-xl font-bold tracking-tight">{upcomingTrip.title}</h3>
                      <p className="text-xs text-slate-300">
                        {upcomingTrip.destinationName} · {upcomingTrip.days} days · {upcomingTrip.adults} adult{upcomingTrip.adults !== 1 ? 's' : ''}
                        {upcomingTrip.children > 0 ? `, ${upcomingTrip.children} child` : ''}
                        {upcomingTrip.startDate ? ` · ${upcomingTrip.startDate} → ${upcomingTrip.endDate ?? ''}` : ''}
                      </p>
                      {upcomingTrip.totalBudgetInr > 0 && (
                        <p className="text-xs text-sky-200 font-mono">
                          Planned Budget: {upcomingTrip.currency} {Math.round(upcomingTrip.totalBudgetInr).toLocaleString()}
                        </p>
                      )}
                    </div>

                    <div className="lg:text-right space-y-2 shrink-0 min-w-[200px]">
                      {liveCountdownMs !== null ? (
                        <>
                          <p className="text-[11px] text-sky-200 flex items-center lg:justify-end gap-1">
                            <CalendarClock className="w-3.5 h-3.5" /> Countdown to Departure
                          </p>
                          <p className="text-2xl font-mono font-bold tabular-nums text-white">
                            {formatLiveCountdown(liveCountdownMs)}
                          </p>
                        </>
                      ) : summary.travelerStage === 'travelling' ? (
                        <>
                          <p className="text-[11px] text-emerald-300 font-semibold">
                            Day {upcomingTrip.currentDayNumber ?? 1} of {upcomingTrip.days}
                          </p>
                          <div className="w-full lg:w-52 h-2 rounded-full bg-white/15 overflow-hidden">
                            <div
                              className="h-full bg-emerald-400 transition-all"
                              style={{ width: `${upcomingTrip.tripProgressPct}%` }}
                            />
                          </div>
                          <p className="text-[11px] text-slate-300 font-mono">
                            {upcomingTrip.tripProgressPct}% elapsed
                          </p>
                        </>
                      ) : (
                        <Link
                          to="/planner"
                          className="inline-block text-xs font-semibold text-sky-200 hover:text-white underline"
                        >
                          Open Trip Planner →
                        </Link>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <p className="text-xs text-slate-600">
                      No trips scheduled yet. Create your first itinerary to unlock live countdowns and progress tracking.
                    </p>
                    <Link to="/planner" className="text-xs font-semibold text-[#1d4ed8] hover:underline shrink-0">
                      Plan a Trip →
                    </Link>
                  </div>
                )}

                {/* Readiness Score Bar */}
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-[#0b1f3a] flex items-center gap-1.5">
                        <ShieldCheck className="w-4 h-4 text-[#1d4ed8]" /> Trip Readiness Score
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Calculated from your scheduled trip, wallet documents, emergency contacts, offline packs, and packed checklist items.
                      </p>
                    </div>
                    <span className="text-xl font-mono font-bold tabular-nums text-[#0b1f3a]">
                      {summary.readiness.scorePct}%
                    </span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-slate-200 overflow-hidden">
                    <div
                      className="h-full bg-[#1d4ed8] transition-all duration-300"
                      style={{ width: `${summary.readiness.scorePct}%` }}
                    />
                  </div>
                  <div className="flex flex-wrap gap-2 text-[11px]">
                    <span className={`px-2.5 py-1 rounded-lg border font-medium ${summary.readiness.hasUpcomingTrip ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-white border-slate-200 text-slate-500'}`}>
                      {summary.readiness.hasUpcomingTrip ? '✓' : '○'} Trip Scheduled
                    </span>
                    <Link
                      to="/dashboard"
                      className={`px-2.5 py-1 rounded-lg border font-medium ${summary.readiness.hasTravelDocument ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-white border-slate-200 text-slate-600 hover:border-[#1d4ed8]'}`}
                    >
                      {summary.readiness.hasTravelDocument ? '✓' : '○'} Wallet Docs ({summary.counts.documents})
                    </Link>
                    <Link
                      to="/safety"
                      className={`px-2.5 py-1 rounded-lg border font-medium ${summary.readiness.hasEmergencyContact ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-white border-slate-200 text-slate-600 hover:border-[#1d4ed8]'}`}
                    >
                      {summary.readiness.hasEmergencyContact ? '✓' : '○'} SOS Contacts ({summary.counts.emergencyContacts})
                    </Link>
                    <button
                      type="button"
                      onClick={() => onJumpTab('checklists')}
                      className={`px-2.5 py-1 rounded-lg border font-medium cursor-pointer ${summary.readiness.checklistPackedPct === 100 && summary.readiness.checklistTotalCount > 0 ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-white border-slate-200 text-slate-600 hover:border-[#1d4ed8]'}`}
                    >
                      Packing {summary.readiness.checklistPackedCount}/{summary.readiness.checklistTotalCount} ({summary.readiness.checklistPackedPct}%)
                    </button>
                    <Link
                      to="/globe"
                      className={`px-2.5 py-1 rounded-lg border font-medium ${summary.readiness.hasOfflinePack ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-white border-slate-200 text-slate-600 hover:border-[#1d4ed8]'}`}
                    >
                      {summary.readiness.hasOfflinePack ? '✓' : '○'} Offline Packs ({summary.counts.offlinePacks})
                    </Link>
                  </div>
                </div>

                {/* 8 Live KPI Cards */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {[
                    { label: 'Total Trips', value: summary.counts.trips, accent: 'text-[#0b1f3a]' },
                    { label: 'Bookings', value: summary.counts.bookings, accent: 'text-[#0b1f3a]' },
                    { label: 'Wallet Docs', value: summary.counts.documents, accent: 'text-[#0b1f3a]' },
                    {
                      label: 'Packing Progress',
                      value: `${summary.readiness.checklistPackedCount}/${summary.readiness.checklistTotalCount}`,
                      accent: 'text-[#1d4ed8]',
                    },
                    { label: 'Pending Reminders', value: summary.reminderMetrics.pending, accent: 'text-[#0b1f3a]' },
                    {
                      label: 'Due 24h / Overdue',
                      value: `${summary.reminderMetrics.dueNext24h} / ${summary.reminderMetrics.overdue}`,
                      accent: summary.reminderMetrics.overdue > 0 ? 'text-rose-700' : 'text-[#0b1f3a]',
                    },
                    { label: 'SOS Contacts', value: summary.counts.emergencyContacts, accent: 'text-[#0b1f3a]' },
                    { label: 'Unread Alerts', value: summary.counts.unreadNotifications, accent: 'text-[#0b1f3a]' },
                  ].map((kpi) => (
                    <div key={kpi.label} className="rounded-xl border border-slate-200 bg-white p-3.5">
                      <p className="text-xs text-slate-500">{kpi.label}</p>
                      <p className={`text-xl font-mono font-bold tabular-nums mt-0.5 ${kpi.accent}`}>
                        {kpi.value}
                      </p>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <p className="text-xs text-slate-500">Unable to load live companion metrics right now.</p>
            )}
          </div>

          {/* Real-Time Reminder Alert Feed */}
          {summary && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold text-[#0b1f3a] flex items-center gap-2">
                      <Bell className="w-4 h-4 text-[#1d4ed8]" /> Real-Time Reminder Queue
                    </h3>
                    <p className="text-xs text-slate-500">
                      Countdowns tick live against synced server time. Actions push instant SSE updates.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {notifPermission !== 'unsupported' && (
                      <button
                        type="button"
                        onClick={onRequestNotifPermission}
                        className={`inline-flex items-center gap-1 text-[11px] font-medium px-2.5 py-1 rounded-lg border cursor-pointer ${
                          notifPermission === 'granted'
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-[#1d4ed8]'
                        }`}
                      >
                        {notifPermission === 'granted' ? (
                          <>
                            <Bell className="w-3 h-3" /> Browser Alerts On
                          </>
                        ) : (
                          <>
                            <BellOff className="w-3 h-3" /> Enable Browser Alerts
                          </>
                        )}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onJumpTab('reminders')}
                      className="text-xs font-semibold text-[#1d4ed8] hover:underline cursor-pointer"
                    >
                      Manage All →
                    </button>
                  </div>
                </div>

                {summary.nextReminders.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    No active reminders queued. Add check-in, hotel, or safety alerts from the Reminders tab.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {summary.nextReminders.map((rem) => {
                      const live = formatDueDeltaLabel(rem.dueAt, rem.status, nowMs);
                      return (
                        <div
                          key={rem.id}
                          className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-600">
                                {rem.category}
                              </span>
                              <span className={`text-[10px] font-semibold font-mono px-2 py-0.5 rounded border ${urgencyBadgeClasses(live.urgency)}`}>
                                {live.urgency === 'overdue' && <AlertTriangle className="w-3 h-3 inline mr-1 -mt-0.5" />}
                                {live.label}
                              </span>
                            </div>
                            <p className="text-sm font-bold text-[#0b1f3a] truncate">{rem.title}</p>
                            <p className="text-[11px] text-slate-500">
                              {new Date(rem.dueAt).toLocaleString()} ({rem.timezone})
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => onReminderAction(rem.id, 'snooze-15m')}
                              className="px-2 py-1 rounded-lg border border-slate-200 bg-white text-[11px] font-medium text-slate-700 hover:border-amber-400 cursor-pointer"
                            >
                              +15m
                            </button>
                            <button
                              type="button"
                              onClick={() => onReminderAction(rem.id, 'snooze-2h')}
                              className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-amber-700 cursor-pointer"
                              title="Snooze 2 hours"
                            >
                              <Clock className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onReminderAction(rem.id, 'complete')}
                              className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-emerald-700 cursor-pointer"
                              title="Complete"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-3">
                <h3 className="text-base font-bold text-[#0b1f3a]">Recent Notifications</h3>
                {summary.recentNotifications.length === 0 ? (
                  <p className="text-xs text-slate-500">No recent platform notifications.</p>
                ) : (
                  <div className="space-y-2">
                    {summary.recentNotifications.map((n) => (
                      <div key={n.id} className={`rounded-xl border p-3 text-xs space-y-0.5 ${n.read ? 'border-slate-200 bg-slate-50' : 'border-blue-200 bg-blue-50/70'}`}>
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[#0b1f3a] truncate">{n.title}</span>
                          {!n.read && <span className="w-2 h-2 rounded-full bg-[#1d4ed8] shrink-0" />}
                        </div>
                        <p className="text-slate-600">{n.message}</p>
                        <p className="text-[10px] text-slate-400">
                          {new Date(n.createdAt).toLocaleString()}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-[#0b1f3a]">Live Companion Tools Ready</h2>
            <p className="text-sm text-slate-600">
              Sign in to unlock your real-time trip countdown, weighted readiness score, SSE-synced reminders, and saved checklists. Below is a live destination weather pulse sourced from Open-Meteo.
            </p>
          </div>
          <Link to="/login" className="shrink-0">
            <Button size="sm">Sign In</Button>
          </Link>
        </div>
      )}

      {/* Live Destination Weather Pulse (real Open-Meteo API, available to both guests & signed-in travelers) */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-[#0b1f3a] flex items-center gap-2">
              <Compass className="w-4 h-4 text-[#1d4ed8]" /> Live Destination Pulse
            </h3>
            <p className="text-xs text-slate-500">
              Real-time outdoor conditions powered by Open-Meteo. Select a hub to check conditions now.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {PULSE_HUBS.map((hub) => (
              <button
                key={hub.key}
                type="button"
                onClick={() => setPulseHub(hub)}
                className={`px-3 py-1 rounded-lg text-xs font-medium border cursor-pointer transition-colors ${
                  pulseHub.key === hub.key
                    ? 'bg-[#0b1f3a] text-white border-[#0b1f3a]'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {hub.name}
              </button>
            ))}
          </div>
        </div>

        {pulseLoading ? (
          <p className="text-xs text-slate-500">Fetching live conditions for {pulseHub.name}...</p>
        ) : pulseError ? (
          <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
            {pulseError}
          </p>
        ) : pulseWeather ? (
          <div className="space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <p className="text-[11px] text-slate-500 flex items-center gap-1">
                  <Thermometer className="w-3.5 h-3.5 text-[#1d4ed8]" /> Temperature
                </p>
                <p className="text-xl font-mono font-bold tabular-nums text-[#0b1f3a] mt-0.5">
                  {pulseWeather.temperatureC.toFixed(1)}°C
                </p>
                <p className="text-[11px] text-slate-500 truncate">{pulseWeather.conditionLabel}</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <p className="text-[11px] text-slate-500 flex items-center gap-1">
                  <CloudRain className="w-3.5 h-3.5 text-[#1d4ed8]" /> Rain Chance
                </p>
                <p className="text-xl font-mono font-bold tabular-nums text-[#0b1f3a] mt-0.5">
                  {pulseWeather.precipitationProbabilityPct}%
                </p>
                <p className="text-[11px] text-slate-500">Feels {pulseWeather.feelsLikeC.toFixed(1)}°C</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <p className="text-[11px] text-slate-500 flex items-center gap-1">
                  <Droplets className="w-3.5 h-3.5 text-[#1d4ed8]" /> Humidity
                </p>
                <p className="text-xl font-mono font-bold tabular-nums text-[#0b1f3a] mt-0.5">
                  {pulseWeather.humidityPct}%
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <p className="text-[11px] text-slate-500 flex items-center gap-1">
                  <Wind className="w-3.5 h-3.5 text-[#1d4ed8]" /> Wind
                </p>
                <p className="text-xl font-mono font-bold tabular-nums text-[#0b1f3a] mt-0.5">
                  {pulseWeather.windSpeedKmh.toFixed(1)} km/h
                </p>
              </div>
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-600 bg-blue-50/60 border border-blue-200 rounded-xl px-3.5 py-2.5">
              <span>{pulseWeather.outdoorAdvisory}</span>
              <span className="text-[10px] text-slate-500 font-mono shrink-0">
                {pulseWeather.provider} · {new Date(pulseWeather.fetchedAt).toLocaleTimeString()}
              </span>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
