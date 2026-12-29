import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Search,
  Copy,
  Check,
  ExternalLink,
  MapPin,
  Database,
  Sparkles,
  FileText,
} from 'lucide-react';
import type { SmartRagSourceDTO } from '../../services/smartPlannerApi';

interface RagKnowledgeSourcesPanelProps {
  planSources: SmartRagSourceDTO[];
  agentSources?: SmartRagSourceDTO[];
  destination: string;
}

function getSafeExternalUrl(raw?: string): string | null {
  if (!raw || typeof raw !== 'string') return null;
  try {
    const u = new URL(raw);
    if (u.protocol === 'https:' || u.protocol === 'http:') return u.toString();
    return null;
  } catch {
    return null;
  }
}

export function RagKnowledgeSourcesPanel({
  planSources,
  agentSources = [],
  destination,
}: RagKnowledgeSourcesPanelProps) {
  const [query, setQuery] = useState('');
  const [entityFilter, setEntityFilter] = useState<string>('all');
  const [originFilter, setOriginFilter] = useState<'all' | 'plan' | 'agent'>('all');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const combined = useMemo(() => {
    const map = new Map<string, SmartRagSourceDTO & { origins: Array<'plan' | 'agent'> }>();
    const add = (src: SmartRagSourceDTO, defaultOrigin: 'plan' | 'agent') => {
      const origin = src.origin ?? defaultOrigin;
      const key = src.chunkKey || `${src.title}::${src.sourceName}`;
      const existing = map.get(key);
      if (existing) {
        if (!existing.origins.includes(origin)) existing.origins.push(origin);
        if ((src.score ?? 0) > (existing.score ?? 0)) existing.score = src.score;
        if (!existing.excerpt && src.excerpt) existing.excerpt = src.excerpt;
        return;
      }
      map.set(key, {
        ...src,
        origins: [origin],
      });
    };
    planSources.forEach((s) => add(s, 'plan'));
    agentSources.forEach((s) => add(s, 'agent'));
    return Array.from(map.values()).sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
  }, [planSources, agentSources]);

  const entityTypes = useMemo(() => {
    const set = new Set<string>();
    combined.forEach((c) => {
      if (c.entityType) set.add(c.entityType);
    });
    return Array.from(set).sort();
  }, [combined]);

  const distinctSourcesCount = useMemo(() => {
    return new Set(combined.map((c) => c.sourceName)).size;
  }, [combined]);

  const maxScore = useMemo(() => {
    return combined.reduce((m, c) => Math.max(m, c.score ?? 0), 0);
  }, [combined]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return combined.filter((c) => {
      if (entityFilter !== 'all' && (c.entityType ?? '') !== entityFilter) return false;
      if (originFilter !== 'all' && !c.origins.includes(originFilter)) return false;
      if (!q) return true;
      return (
        c.title.toLowerCase().includes(q) ||
        c.sourceName.toLowerCase().includes(q) ||
        (c.chunkKey ?? '').toLowerCase().includes(q) ||
        (c.excerpt ?? '').toLowerCase().includes(q) ||
        c.city.toLowerCase().includes(q)
      );
    });
  }, [combined, query, entityFilter, originFilter]);

  const handleCopyChunkRef = async (refKey: string) => {
    try {
      await navigator.clipboard.writeText(refKey);
      setCopiedKey(refKey);
      setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      // Clipboard unavailable in restricted contexts
    }
  };

  return (
    <div className="space-y-4">
      {/* Header Summary */}
      <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-[#1d4ed8]" />
            <h3 className="text-sm font-bold text-[#0b1f3a]">
              RAG Knowledge Sources &amp; Chunk References
            </h3>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Verified reference chunks retrieved from PostgreSQL (<span className="font-mono text-[11px]">rag_knowledge_chunks</span>) to ground the {destination} itinerary and AI agent answers.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 shrink-0 text-xs">
          <div className="bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-center">
            <p className="font-mono font-bold text-[#0b1f3a]">{combined.length}</p>
            <p className="text-[10px] text-slate-500">Chunks Cited</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-center">
            <p className="font-mono font-bold text-[#0b1f3a]">{distinctSourcesCount}</p>
            <p className="text-[10px] text-slate-500">Sources</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg px-3 py-1.5 flex items-center gap-1.5">
            <Database className="w-3.5 h-3.5 text-emerald-600" />
            <div className="text-left">
              <p className="font-semibold text-[11px] text-[#0b1f3a] leading-tight">Hybrid / Lexical</p>
              <p className="text-[10px] text-slate-500 leading-tight">PostgreSQL RAG</p>
            </div>
          </div>
        </div>
      </div>

      {/* Search & Filters */}
      {combined.length > 0 && (
        <div className="flex flex-col sm:flex-row gap-2.5 sm:items-center">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by chunk key, title, source, or keyword..."
              aria-label="Filter RAG knowledge chunks"
              className="w-full pl-8.5 pr-3 py-2 text-xs rounded-lg border border-slate-300 focus:border-[#1d4ed8] focus:outline-none"
            />
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {agentSources.length > 0 && (
              <select
                value={originFilter}
                onChange={(e) => setOriginFilter(e.target.value as 'all' | 'plan' | 'agent')}
                aria-label="Filter by retrieval stage"
                className="px-2.5 py-2 text-xs rounded-lg border border-slate-300 bg-white focus:border-[#1d4ed8] focus:outline-none"
              >
                <option value="all">All Stages</option>
                <option value="plan">Trip Plan</option>
                <option value="agent">AI Agent</option>
              </select>
            )}
            <select
              value={entityFilter}
              onChange={(e) => setEntityFilter(e.target.value)}
              aria-label="Filter by chunk category"
              className="px-2.5 py-2 text-xs rounded-lg border border-slate-300 bg-white focus:border-[#1d4ed8] focus:outline-none capitalize"
            >
              <option value="all">All Types</option>
              {entityTypes.map((type) => (
                <option key={type} value={type} className="capitalize">
                  {type}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {/* Empty States */}
      {combined.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center space-y-2">
          <FileText className="w-7 h-7 text-slate-400 mx-auto" />
          <p className="text-sm font-semibold text-[#0b1f3a]">No RAG chunks retrieved for this query</p>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            No matching reference records were found in PostgreSQL for {destination}. Custom itinerary slots are clearly marked as estimated rather than grounded citations.
          </p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-600">
          No chunks match your current search or filter.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((src, idx) => {
            const safeUrl = getSafeExternalUrl(src.sourceUrl);
            const refKey = src.chunkKey || `chunk-${idx + 1}`;
            const scoreVal = typeof src.score === 'number' ? src.score : 0;
            const relPct = maxScore > 0 ? Math.max(8, Math.round((scoreVal / maxScore) * 100)) : 0;
            const hasCoords =
              typeof src.lat === 'number' &&
              typeof src.lng === 'number' &&
              Number.isFinite(src.lat) &&
              Number.isFinite(src.lng);

            return (
              <article
                key={refKey}
                className="rounded-xl border border-slate-200 bg-white p-4 space-y-2.5 hover:border-blue-200 transition-colors"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h4 className="text-sm font-bold text-[#0b1f3a]">{src.title}</h4>
                      {src.entityType && (
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-semibold uppercase tracking-wide">
                          {src.entityType}
                        </span>
                      )}
                      {src.origins.includes('plan') && (
                        <span className="px-2 py-0.5 rounded bg-blue-50 text-[#1d4ed8] text-[10px] font-semibold">
                          Trip Plan
                        </span>
                      )}
                      {src.origins.includes('agent') && (
                        <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded bg-violet-50 text-violet-700 text-[10px] font-semibold">
                          <Sparkles className="w-2.5 h-2.5" />
                          AI Agent
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                      <span className="font-mono bg-slate-50 border border-slate-200 px-2 py-0.5 rounded text-slate-700">
                        ref: {refKey}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleCopyChunkRef(refKey)}
                        className="inline-flex items-center gap-1 text-[#1d4ed8] hover:underline cursor-pointer font-medium"
                      >
                        {copiedKey === refKey ? (
                          <>
                            <Check className="w-3 h-3" /> Copied
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" /> Copy ref
                          </>
                        )}
                      </button>
                      {src.city && (
                        <span>
                          · {src.city}
                          {src.country ? `, ${src.country}` : ''}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Relevance Score */}
                  <div className="sm:text-right shrink-0 w-full sm:w-28 space-y-1">
                    <div className="flex sm:justify-end items-baseline gap-1">
                      <span className="text-[10px] text-slate-500 uppercase">Score</span>
                      <span className="font-mono text-xs font-bold text-[#0b1f3a]">
                        {scoreVal.toFixed(3)}
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#1d4ed8]"
                        style={{ width: `${relPct}%` }}
                      />
                    </div>
                  </div>
                </div>

                {src.excerpt && (
                  <blockquote className="text-xs text-slate-700 leading-relaxed bg-slate-50/80 border-l-2 border-[#1d4ed8] pl-3 py-2 rounded-r-lg">
                    {src.excerpt}
                  </blockquote>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-slate-500">
                  <div className="flex flex-wrap items-center gap-3">
                    <span>
                      Source: <strong className="text-slate-700">{src.sourceName}</strong>
                    </span>
                    {hasCoords && (
                      <span className="inline-flex items-center gap-1 font-mono text-[10px] text-slate-600">
                        <MapPin className="w-3 h-3 text-emerald-600" />
                        {src.lat!.toFixed(4)}, {src.lng!.toFixed(4)}
                      </span>
                    )}
                  </div>
                  {safeUrl && (
                    <a
                      href={safeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[#1d4ed8] hover:underline font-medium"
                    >
                      Official Reference
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      <p className="text-[11px] text-slate-500 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 leading-relaxed">
        Knowledge chunks provide static destination facts only — live weather, OSRM road distances, and programmatic INR cost estimates are retrieved separately and never fabricated by the RAG store.
      </p>
    </div>
  );
}
