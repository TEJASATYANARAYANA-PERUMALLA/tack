import { useCallback, useEffect, useState } from 'react';
import { ShieldAlert, RefreshCw, CheckCircle2, EyeOff, XCircle, Lock } from 'lucide-react';
import { apiClient, type SocialModerationOverviewDTO } from '../../services/apiClient';

interface Props {
  isRealAdmin: boolean;
  showToast: (msg: string, tone?: 'info' | 'success' | 'error') => void;
}

export function CommunityModerationPanel({ isRealAdmin, showToast }: Props) {
  const [data, setData] = useState<SocialModerationOverviewDTO | null>(null);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!isRealAdmin) return;
    setLoading(true);
    try {
      const res = await apiClient.getAdminSocialModeration();
      setData(res);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load moderation queue.', 'error');
    } finally {
      setLoading(false);
    }
  }, [isRealAdmin, showToast]);

  useEffect(() => {
    void load();
  }, [load]);

  const resolve = async (
    id: string,
    status: 'REVIEWED' | 'DISMISSED' | 'ACTION_TAKEN',
    hideTargetContent = false
  ) => {
    setBusyId(id);
    try {
      await apiClient.resolveAdminSocialReport(id, { status, hideTargetContent });
      showToast(
        hideTargetContent ? 'Report resolved and target hidden.' : `Report marked ${status}.`,
        'success'
      );
      await load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to resolve report.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  if (!isRealAdmin) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-2">
        <h2 className="text-lg font-bold text-[#0b1f3a] flex items-center gap-2">
          <Lock className="w-5 h-5 text-[#1d4ed8]" /> Administrator Access Required
        </h2>
        <p className="text-sm text-slate-600">
          Community moderation totals and user content reports are strictly protected server-side and available only to authenticated <strong>ADMIN</strong> accounts.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-2xl border border-slate-200 p-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#0b1f3a] flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-[#1d4ed8]" /> Community &amp; Moderation
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {data?.privacyNote ?? 'Aggregate community metrics and reported items only. Private group chats and DMs are never exposed.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-[#0b1f3a] hover:bg-slate-50 cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </div>

      {data && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
            {[
              { label: 'Public & Private Profiles', value: data.totals.socialProfiles },
              { label: 'Travel Posts', value: data.totals.travelPosts },
              { label: 'Communities', value: data.totals.communities },
              { label: 'Travel Reviews', value: data.totals.reviews },
              { label: 'Collaborative Group Trips', value: data.totals.groupTrips },
              { label: 'Open Reports', value: data.totals.openReports },
            ].map((item) => (
              <div key={item.label} className="bg-white rounded-2xl border border-slate-200 p-4">
                <p className="text-xs text-slate-500">{item.label}</p>
                <p className="text-2xl font-mono font-bold tabular-nums text-[#0b1f3a] mt-1">
                  {item.value}
                </p>
              </div>
            ))}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
            <h3 className="text-base font-bold text-[#0b1f3a]">Reports Queue</h3>
            {data.reports.length === 0 ? (
              <p className="text-sm text-slate-500">No community reports in queue.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {data.reports.map((report) => (
                  <div
                    key={report.id}
                    className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-mono font-semibold text-[#0b1f3a]">{report.targetType}</span>
                        <span className="text-slate-400">·</span>
                        <span className="font-semibold text-[#1d4ed8]">{report.status}</span>
                        <span className="text-slate-400">·</span>
                        <span className="text-slate-500">
                          {new Date(report.createdAt).toLocaleString('en-IN')}
                        </span>
                      </div>
                      <p className="text-sm text-slate-800">{report.reason}</p>
                      <p className="text-[11px] font-mono text-slate-500">Target ID: {report.targetId}</p>
                    </div>
                    {report.status === 'OPEN' && (
                      <div className="flex flex-wrap gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={busyId === report.id}
                          onClick={() => void resolve(report.id, 'ACTION_TAKEN', true)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 cursor-pointer disabled:opacity-50"
                        >
                          <EyeOff className="w-3.5 h-3.5" /> Hide Target
                        </button>
                        <button
                          type="button"
                          disabled={busyId === report.id}
                          onClick={() => void resolve(report.id, 'REVIEWED', false)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-[#0b1f3a] hover:bg-slate-50 cursor-pointer disabled:opacity-50"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Mark Reviewed
                        </button>
                        <button
                          type="button"
                          disabled={busyId === report.id}
                          onClick={() => void resolve(report.id, 'DISMISSED', false)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer disabled:opacity-50"
                        >
                          <XCircle className="w-3.5 h-3.5" /> Dismiss
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
