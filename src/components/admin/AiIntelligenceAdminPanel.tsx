import React, { useEffect, useState } from 'react';
import { Sparkles, RefreshCw } from 'lucide-react';
import { apiClient } from '../../services/apiClient';
import { Button } from '../ui/Button';

interface Props {
  isRealAdmin: boolean;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export function AiIntelligenceAdminPanel({ isRealAdmin, showToast }: Props) {
  const [data, setData] = useState<Awaited<ReturnType<typeof apiClient.getAdminAiOverview>> | null>(null);
  const [loading, setLoading] = useState(false);

  const load = async () => {
    if (!isRealAdmin) return;
    setLoading(true);
    try {
      const res = await apiClient.getAdminAiOverview();
      setData(res);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load AI Intelligence metrics.', 'error');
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
          <Sparkles className="w-5 h-5 text-[#1d4ed8]" /> AI Intelligence Monitoring
        </h2>
        <p className="text-sm text-slate-600">
          Gemini model configuration, AI request latency, conversation stats, RAG coverage, and MCP execution metrics are restricted to authenticated <strong>ADMIN</strong> accounts.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#0b1f3a] flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-[#1d4ed8]" /> AI Intelligence Operations
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Live status across Gemini orchestration, PostgreSQL RAG, MCP tools, conversations, and personalization.
          </p>
        </div>
        <Button size="sm" variant="outline" onClick={() => void load()} disabled={loading}>
          <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </Button>
      </div>

      {!data ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 text-sm text-slate-500">
          Loading AI Intelligence metrics…
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              {
                label: 'Gemini Integration',
                value: data.gemini.configured ? 'Configured' : 'Unset',
                sub: data.gemini.configuredModel,
              },
              {
                label: 'AI Requests',
                value: String(data.gemini.totalRequests),
                sub: `${data.gemini.okRequests} ok · ${data.gemini.degradedRequests} fallback · ${data.gemini.blockedRequests} blocked`,
              },
              {
                label: 'Avg AI Latency',
                value: `${data.gemini.avgLatencyMs} ms`,
                sub: `${data.conversationsCount} saved conversations`,
              },
              {
                label: 'RAG & MCP',
                value: `${data.rag.totalChunks} / ${data.mcp.connectedServers}`,
                sub: `chunks indexed · MCP connected (${data.mcp.totalCalls} calls)`,
              },
            ].map((k) => (
              <div key={k.label} className="bg-white rounded-2xl border border-slate-200 p-4">
                <p className="text-xs text-slate-500">{k.label}</p>
                <p className="text-xl font-mono font-bold tabular-nums text-[#0b1f3a] mt-1">{k.value}</p>
                <p className="text-[11px] text-slate-500 mt-1">{k.sub}</p>
              </div>
            ))}
          </div>

          <div className="grid sm:grid-cols-3 gap-4 text-xs">
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <p className="text-slate-500">Saved Itinerary Versions</p>
              <p className="text-2xl font-mono font-bold text-[#0b1f3a] mt-1">{data.itineraryVersionsCount}</p>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <p className="text-slate-500">Active Price Alerts</p>
              <p className="text-2xl font-mono font-bold text-[#0b1f3a] mt-1">{data.priceAlertsCount}</p>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <p className="text-slate-500">Embedded RAG Chunks</p>
              <p className="text-2xl font-mono font-bold text-[#0b1f3a] mt-1">{data.rag.embeddedChunks}</p>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
