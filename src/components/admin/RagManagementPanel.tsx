import React, { useCallback, useEffect, useState } from 'react';
import {
  BookOpen,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
  Database,
  ShieldCheck,
  Edit3,
} from 'lucide-react';
import { apiClient } from '../../services/apiClient';
import { Button } from '../ui/Button';

type RagItem = {
  id: string;
  chunkKey: string;
  entityType: string;
  entityKey: string;
  title: string;
  content: string;
  city: string;
  region: string;
  country: string;
  sourceName: string;
  sourceUrl: string;
  hasEmbedding: boolean;
  updatedAt: string;
};

type RagOverview = {
  items: RagItem[];
  stats: {
    totalChunks: number;
    embeddedChunks: number;
    customDocs: number;
    countriesCount: number;
    retrieverMode: string;
    vectorExtensionNote: string;
  };
  countries: Array<{ country: string; count: number }>;
};

interface Props {
  isRealAdmin: boolean;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export function RagManagementPanel({ isRealAdmin, showToast }: Props) {
  const [data, setData] = useState<RagOverview | null>(null);
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState('');
  const [countryFilter, setCountryFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [editing, setEditing] = useState<RagItem | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<RagItem | null>(null);

  // Add / edit fields
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [country, setCountry] = useState('');
  const [city, setCity] = useState('');
  const [entityType, setEntityType] = useState<'guide' | 'city' | 'attraction' | 'temple' | 'policy' | 'safety' | 'faq' | 'cultural'>('guide');
  const [sourceName, setSourceName] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [formErr, setFormErr] = useState<string | null>(null);

  const loadDocs = useCallback(async () => {
    if (!isRealAdmin) return;
    setLoading(true);
    try {
      const res = await apiClient.getAdminRagDocuments({
        q: query.trim() || undefined,
        country: countryFilter || undefined,
        entityType: typeFilter || undefined,
        limit: 40,
      });
      setData(res);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load RAG documents.', 'error');
    } finally {
      setLoading(false);
    }
  }, [isRealAdmin, query, countryFilter, typeFilter, showToast]);

  useEffect(() => {
    void loadDocs();
  }, [loadDocs]);

  if (!isRealAdmin) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
        <div className="flex items-center gap-2.5">
          <BookOpen className="w-5 h-5 text-[#1d4ed8]" />
          <h2 className="text-lg font-bold text-[#0b1f3a]">RAG Knowledge Base Management</h2>
        </div>
        <p className="text-sm text-slate-600">
          Document ingestion, chunking, metadata filtering, catalog re-sync, and deletion are enforced server-side and restricted to authenticated <strong>ADMIN</strong> accounts.
        </p>
        <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-xs text-slate-600 flex items-start gap-2.5">
          <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
          <p>
            Uploaded guides are scanned for instruction-override attacks, deduplicated via SHA-256 content hashes, chunked cleanly into PostgreSQL, and served with source attribution.
          </p>
        </div>
      </div>
    );
  }

  const handleIngest = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormErr(null);
    try {
      const res = await apiClient.ingestAdminRagDocument({
        title: title.trim(),
        content: content.trim(),
        country: country.trim() || undefined,
        city: city.trim() || undefined,
        entityType,
        sourceName: sourceName.trim(),
        sourceUrl: sourceUrl.trim() || undefined,
      });
      if (res.duplicate) {
        showToast('Duplicate document detected — skipped re-insertion.', 'info');
      } else {
        showToast(`Indexed ${res.chunksCreated} chunk(s) (${res.embeddedCount} embedded).`, 'success');
      }
      setShowAdd(false);
      setTitle('');
      setContent('');
      setCountry('');
      setCity('');
      setSourceName('');
      setSourceUrl('');
      await loadDocs();
    } catch (err) {
      setFormErr(err instanceof Error ? err.message : 'Document ingestion failed.');
    }
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setFormErr(null);
    try {
      await apiClient.updateAdminRagDocument(editing.id, {
        title: editing.title,
        content: editing.content,
        country: editing.country,
        city: editing.city,
        sourceName: editing.sourceName,
      });
      showToast('Knowledge chunk updated.', 'success');
      setEditing(null);
      await loadDocs();
    } catch (err) {
      setFormErr(err instanceof Error ? err.message : 'Failed to update chunk.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#0b1f3a] flex items-center gap-2">
            <Database className="w-5 h-5 text-[#1d4ed8]" />
            RAG Knowledge Base
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Grounded travel guides, safety guidance, policies, and verified catalog chunks stored in PostgreSQL.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={loading}
            onClick={async () => {
              setLoading(true);
              try {
                const r = await apiClient.reseedAdminRagCatalog();
                showToast(`Synced ${r.indexed} catalog chunks.`, 'success');
                await loadDocs();
              } catch {
                showToast('Catalog re-sync failed.', 'error');
              } finally {
                setLoading(false);
              }
            }}
          >
            <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${loading ? 'animate-spin' : ''}`} />
            Re-sync Catalog
          </Button>
          <Button size="sm" onClick={() => setShowAdd(true)}>
            <Plus className="w-3.5 h-3.5 mr-1.5" />
            Ingest Guide
          </Button>
        </div>
      </div>

      {data && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { label: 'Total Chunks', value: String(data.stats.totalChunks), sub: `${data.stats.customDocs} custom guide chunks` },
            { label: 'Embedded Chunks', value: String(data.stats.embeddedChunks), sub: 'Optional Gemini embeddings' },
            { label: 'Countries Covered', value: String(data.stats.countriesCount), sub: 'Metadata-filterable' },
            { label: 'Retriever Mode', value: 'Hybrid', sub: 'PostgreSQL lexical + vector JSONB' },
          ].map((k) => (
            <div key={k.label} className="bg-white rounded-2xl border border-slate-200 p-4">
              <p className="text-xs text-slate-500">{k.label}</p>
              <p className="text-2xl font-mono font-bold tabular-nums text-[#0b1f3a] mt-1">{k.value}</p>
              <p className="text-[11px] text-slate-500 mt-1">{k.sub}</p>
            </div>
          ))}
        </div>
      )}

      {/* Search & Filters */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap gap-2 items-center">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search knowledge chunks, titles, or sources…"
            className="w-full pl-8 pr-3 py-2 text-xs rounded-lg border border-slate-300"
          />
        </div>
        <select
          value={countryFilter}
          onChange={(e) => setCountryFilter(e.target.value)}
          className="px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white"
        >
          <option value="">All countries</option>
          {data?.countries.map((c) => (
            <option key={c.country} value={c.country}>
              {c.country} ({c.count})
            </option>
          ))}
        </select>
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white"
        >
          <option value="">All types</option>
          {['guide', 'city', 'attraction', 'temple', 'policy', 'safety', 'faq', 'cultural'].map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
      </div>

      {/* Document List */}
      <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100">
        {!data || data.items.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            No knowledge chunks match the current filter.
          </div>
        ) : (
          data.items.map((item) => (
            <div key={item.id} className="p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div className="space-y-1 flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-bold text-[#0b1f3a]">{item.title}</p>
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700 uppercase">
                    {item.entityType}
                  </span>
                  {item.hasEmbedding && (
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-emerald-50 text-emerald-700">
                      embedded
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-600 line-clamp-2">{item.content}</p>
                <p className="text-[11px] text-slate-400">
                  Source: <strong className="text-slate-600">{item.sourceName}</strong>
                  {item.city || item.country ? ` · ${[item.city, item.country].filter(Boolean).join(', ')}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setEditing({
                      ...item,
                      title: item.title ?? '',
                      country: item.country ?? '',
                      city: item.city ?? '',
                      content: item.content ?? '',
                    });
                    setFormErr(null);
                  }}
                >
                  <Edit3 className="w-3 h-3" />
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setConfirmDelete(item)}
                >
                  <Trash2 className="w-3 h-3 text-rose-600" />
                </Button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Ingest Modal */}
      {showAdd && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={(e) => void handleIngest(e)}
            className="bg-white rounded-2xl border border-slate-200 max-w-xl w-full p-6 space-y-3 shadow-xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-base font-bold text-[#0b1f3a]">Ingest Verified Knowledge Guide</h3>
                <p className="text-xs text-slate-500">Auto-chunked, deduplicated, and safety-screened (max 40 KB).</p>
              </div>
              <button type="button" onClick={() => setShowAdd(false)} className="p-1 rounded hover:bg-slate-100 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            {formErr && <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">{formErr}</p>}
            <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Guide title (e.g., Goa Monsoon Travel Tips)" className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300" />
            <div className="grid grid-cols-3 gap-2 text-xs">
              <input value={country} onChange={(e) => setCountry(e.target.value)} placeholder="Country" className="px-3 py-2 rounded-lg border border-slate-300" />
              <input value={city} onChange={(e) => setCity(e.target.value)} placeholder="City" className="px-3 py-2 rounded-lg border border-slate-300" />
              <select value={entityType} onChange={(e) => setEntityType(e.target.value as typeof entityType)} className="px-2 py-2 rounded-lg border border-slate-300 bg-white">
                {['guide', 'city', 'attraction', 'temple', 'policy', 'safety', 'faq', 'cultural'].map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <input required value={sourceName} onChange={(e) => setSourceName(e.target.value)} placeholder="Source name (e.g., Goa Tourism)" className="px-3 py-2 rounded-lg border border-slate-300" />
              <input value={sourceUrl} onChange={(e) => setSourceUrl(e.target.value)} placeholder="https://official-source.example (optional)" className="px-3 py-2 rounded-lg border border-slate-300" />
            </div>
            <textarea required rows={7} value={content} onChange={(e) => setContent(e.target.value)} placeholder="Paste factual guide content, safety tips, or official policy text…" className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300" />
            <div className="flex justify-end gap-2 pt-1">
              <Button type="button" variant="outline" size="sm" onClick={() => setShowAdd(false)}>Cancel</Button>
              <Button type="submit" size="sm">Ingest & Chunk</Button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form onSubmit={(e) => void handleUpdate(e)} className="bg-white rounded-2xl border border-slate-200 max-w-xl w-full p-6 space-y-3 shadow-xl">
            <h3 className="text-base font-bold text-[#0b1f3a]">Edit Knowledge Chunk</h3>
            {formErr && <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">{formErr}</p>}
            <input value={editing.title ?? ''} onChange={(e) => setEditing({ ...editing, title: e.target.value })} className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300" />
            <div className="grid grid-cols-2 gap-2 text-xs">
              <input value={editing.country ?? ''} onChange={(e) => setEditing({ ...editing, country: e.target.value })} placeholder="Country" className="px-3 py-2 rounded-lg border border-slate-300" />
              <input value={editing.city ?? ''} onChange={(e) => setEditing({ ...editing, city: e.target.value })} placeholder="City" className="px-3 py-2 rounded-lg border border-slate-300" />
            </div>
            <textarea rows={6} value={editing.content ?? ''} onChange={(e) => setEditing({ ...editing, content: e.target.value })} className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300" />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setEditing(null)}>Cancel</Button>
              <Button type="submit" size="sm">Save Changes</Button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Confirm */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-sm w-full p-5 space-y-4 shadow-xl">
            <h3 className="text-base font-bold text-[#0b1f3a]">Delete Knowledge Chunk?</h3>
            <p className="text-xs text-slate-600">Remove “{confirmDelete.title}” from the RAG index? Catalog chunks can be restored with Re-sync Catalog.</p>
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setConfirmDelete(null)}>Cancel</Button>
              <Button
                size="sm"
                onClick={async () => {
                  const id = confirmDelete.id;
                  setConfirmDelete(null);
                  try {
                    await apiClient.deleteAdminRagDocument(id);
                    showToast('Knowledge chunk deleted.', 'success');
                    await loadDocs();
                  } catch {
                    showToast('Delete failed.', 'error');
                  }
                }}
              >
                Delete
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
