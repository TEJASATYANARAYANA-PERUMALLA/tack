import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Sparkles, Send, BookOpen, Wrench, AlertCircle, ArrowRight } from 'lucide-react';
import { apiClient } from '../../services/apiClient';
import { Button } from '../ui/Button';

const QUICK_PROMPTS = [
  'What is the weather in Singapore right now?',
  'Plan a 3-day trip to Hyderabad',
  'Convert 100 USD to INR',
  'Famous temples in Tamil Nadu',
];

export function McpTravelAssistantCard() {
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    reply: string;
    model: string;
    degraded: boolean;
    ragSources: Array<{ title: string; sourceName: string; city: string; country: string }>;
    mcpToolsUsed: Array<{
      serverKey: string;
      toolName: string;
      status: string;
      cacheHit: boolean;
      durationMs: number;
    }>;
  } | null>(null);

  const ask = async (query: string) => {
    const trimmed = query.trim();
    if (trimmed.length < 2) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.askMcpAssistant(trimmed);
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach the AI assistant right now.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="bg-slate-50 rounded-2xl border border-slate-200 p-5 sm:p-7 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-[#0b1f3a] flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-[#1d4ed8]" />
              Ask YatraSaathi AI (Live Weather, RAG &amp; MCP Tools)
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Grounded answers combining verified travel guides with live Open-Meteo weather and exchange rates. Never invents bookings or fares.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            {result && (
              <span className="text-[11px] font-medium text-slate-500 border border-slate-200 bg-white rounded-lg px-2.5 py-1">
                {result.degraded ? 'Direct MCP + RAG fallback' : result.model}
              </span>
            )}
            <Link
              to="/ai"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#1d4ed8] hover:underline"
            >
              Full AI Workspace <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void ask(input);
          }}
          className="flex flex-col sm:flex-row gap-2"
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about weather, temples, currency conversion, or trip ideas…"
            aria-label="Ask YatraSaathi AI assistant"
            className="flex-1 px-4 py-2.5 text-sm rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]/30"
          />
          <Button type="submit" disabled={loading || input.trim().length < 2}>
            <Send className="w-4 h-4 mr-1.5" />
            {loading ? 'Checking…' : 'Ask AI'}
          </Button>
        </form>

        <div className="flex flex-wrap gap-2">
          {QUICK_PROMPTS.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => {
                setInput(q);
                void ask(q);
              }}
              className="text-xs px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-700 hover:border-[#1d4ed8] hover:text-[#1d4ed8] transition-colors cursor-pointer"
            >
              {q}
            </button>
          ))}
        </div>

        {error && (
          <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs text-rose-700 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            {error}
          </div>
        )}

        {result && (
          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
            <p className="text-sm text-slate-800 whitespace-pre-line leading-relaxed">{result.reply}</p>

            {(result.mcpToolsUsed.length > 0 || result.ragSources.length > 0) && (
              <div className="pt-3 border-t border-slate-100 flex flex-wrap gap-3 text-[11px] text-slate-600">
                {result.mcpToolsUsed.map((t, i) => (
                  <span
                    key={`${t.toolName}-${i}`}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-sky-50 text-sky-800 border border-sky-200"
                  >
                    <Wrench className="w-3 h-3" />
                    {t.toolName} ({t.durationMs}ms)
                  </span>
                ))}
                {result.ragSources.slice(0, 3).map((s, i) => (
                  <span
                    key={`${s.title}-${i}`}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200"
                  >
                    <BookOpen className="w-3 h-3" />
                    {s.title} · {s.sourceName}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
