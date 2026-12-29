import React, { useEffect, useState } from 'react';
import { Smartphone, RefreshCw } from 'lucide-react';
import { apiClient } from '../../services/apiClient';
import { Button } from '../ui/Button';

interface Props {
  isRealAdmin: boolean;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export function CompanionAdminPanel({ isRealAdmin, showToast }: Props) {
  const [data, setData] = useState<Awaited<ReturnType<typeof apiClient.getAdminCompanionOverview>> | null>(null);
  const [loading, setLoading] = useState(false);

  const load = async () => {
    if (!isRealAdmin) return;
    setLoading(true);
    try {
      const res = await apiClient.getAdminCompanionOverview();
      setData(res);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load companion metrics.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isRealAdmin]);

  if (!isRealAdmin) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-2">
        <h2 className="text-lg font-bold text-[#0b1f3a] flex items-center gap-2">
          <Smartphone className="w-5 h-5 text-[#1d4ed8]" /> Smart Travel Companion Monitoring
        </h2>
        <p className="text-sm text-slate-600">
          Aggregate voice, AI camera, translator, reminder, checklist, wallet, and safety usage counts require an authenticated <strong>ADMIN</strong> account.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#0b1f3a] flex items-center gap-2">
            <Smartphone className="w-5 h-5 text-[#1d4ed8]" /> Smart Travel Companion Monitoring
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Aggregate operational counts only — private documents, precise locations, and raw recordings are never exposed.
          </p>
        </div>
        <Button size="sm" variant="outline" onClick={() => void load()} disabled={loading}>
          <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </Button>
      </div>

      {data && (
        <>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <p className="text-xs text-slate-500">Wallet Documents</p>
              <p className="text-2xl font-bold text-[#0b1f3a] mt-1 tabular-nums">{data.counts.travelDocuments}</p>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <p className="text-xs text-slate-500">Voice Sessions</p>
              <p className="text-2xl font-bold text-[#0b1f3a] mt-1 tabular-nums">{data.counts.voiceSessions}</p>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <p className="text-xs text-slate-500">Saved Translations</p>
              <p className="text-2xl font-bold text-[#0b1f3a] mt-1 tabular-nums">{data.counts.savedTranslations}</p>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <p className="text-xs text-slate-500">Travel Reminders</p>
              <p className="text-2xl font-bold text-[#0b1f3a] mt-1 tabular-nums">{data.counts.travelReminders}</p>
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 text-xs space-y-2">
              <h3 className="text-sm font-semibold text-[#0b1f3a]">Companion Usage</h3>
              <div className="flex justify-between"><span>Packing Checklists</span><strong className="tabular-nums">{data.counts.travelChecklists}</strong></div>
              <div className="flex justify-between"><span>Emergency Contacts</span><strong className="tabular-nums">{data.counts.emergencyContacts}</strong></div>
              <div className="flex justify-between"><span>Journal Entries</span><strong className="tabular-nums">{data.counts.journalEntries}</strong></div>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-5 text-xs space-y-2">
              <h3 className="text-sm font-semibold text-[#0b1f3a]">Multimodal AI Health</h3>
              <div className="flex justify-between"><span>Gemini Configured</span><strong>{data.geminiConfigured ? 'Yes' : 'No'}</strong></div>
              <div className="flex justify-between"><span>Vision &amp; Translate Calls</span><strong className="tabular-nums">{data.aiVisionAndTranslation.total}</strong></div>
              <div className="flex justify-between"><span>Errors</span><strong className="tabular-nums">{data.aiVisionAndTranslation.errors}</strong></div>
              <div className="flex justify-between"><span>Avg Latency</span><strong className="tabular-nums">{data.aiVisionAndTranslation.avgLatencyMs}ms</strong></div>
            </div>
          </div>
          <p className="text-[11px] text-slate-500">{data.privacyPolicy}</p>
        </>
      )}
    </div>
  );
}
