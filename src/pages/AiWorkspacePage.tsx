import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Sparkles,
  MessageSquare,
  Wallet,
  Route,
  Bell,
  Sliders,
  Plus,
  Trash2,
  Send,
  Mic,
  BookOpen,
  Wrench,
  AlertTriangle,
  CheckCircle2,
  Save,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiClient } from '../services/apiClient';
import { Button } from '../components/ui/Button';

type WorkspaceTab = 'chat' | 'budget' | 'optimizer' | 'prices' | 'preferences';

const SUGGESTED_PROMPTS = [
  'Plan a 7-day trip to Japan under ₹1,00,000',
  'What is the weather in Singapore right now?',
  'Create a South India temple tour',
  'Find peaceful destinations in India',
  'Convert 100 USD to INR',
];

const BUDGET_STYLES = [
  'budget', 'backpacking', 'mid-range', 'luxury', 'adventure', 'family',
  'romantic', 'pilgrimage', 'cultural', 'nature', 'wildlife', 'business', 'solo',
] as const;

const OPTIMIZER_PRESETS = {
  hyderabad: [
    { id: 'h1', name: 'Charminar', lat: 17.3616, lng: 78.4747, durationMins: 75, category: 'outdoor' as const },
    { id: 'h2', name: 'Golconda Fort', lat: 17.3833, lng: 78.4011, durationMins: 120, category: 'outdoor' as const },
    { id: 'h3', name: 'Salar Jung Museum', lat: 17.3713, lng: 78.4804, durationMins: 110, category: 'indoor' as const },
    { id: 'h4', name: 'Hussain Sagar Lake', lat: 17.4239, lng: 78.4738, durationMins: 60, category: 'outdoor' as const },
  ],
  singapore: [
    { id: 's1', name: 'Marina Bay Sands', lat: 1.2834, lng: 103.8607, durationMins: 90, category: 'indoor' as const },
    { id: 's2', name: 'Gardens by the Bay', lat: 1.2816, lng: 103.8636, durationMins: 150, category: 'outdoor' as const },
    { id: 's3', name: 'National Gallery Singapore', lat: 1.2902, lng: 103.8515, durationMins: 120, category: 'indoor' as const },
    { id: 's4', name: 'Sentosa Island', lat: 1.2494, lng: 103.8303, durationMins: 180, category: 'outdoor' as const },
  ],
};

export function AiWorkspacePage() {
  const { isFirebaseAuthenticated, showToast } = useApp();
  const [tab, setTab] = useState<WorkspaceTab>('chat');

  // Chat state
  const [conversations, setConversations] = useState<Array<{ id: string; title: string; updatedAt: string }>>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<
    Array<{
      id: string;
      role: string;
      content: string;
      ragSources?: Array<{ title: string; sourceName: string }>;
      toolsUsed?: Array<{ toolName: string; durationMs?: number }>;
    }>
  >([]);
  const [chatInput, setChatInput] = useState('');
  const [chatBusy, setChatBusy] = useState(false);
  const [confirmDeleteConv, setConfirmDeleteConv] = useState<string | null>(null);

  // Budget state
  const [bDest, setBDest] = useState('Goa');
  const [bDays, setBDays] = useState(4);
  const [bAdults, setBAdults] = useState(2);
  const [bChildren, setBChildren] = useState(0);
  const [bStyle, setBStyle] = useState<(typeof BUDGET_STYLES)[number]>('mid-range');
  const [bCurrency, setBCurrency] = useState('INR');
  const [bTarget, setBTarget] = useState('25000');
  const [budgetRes, setBudgetRes] = useState<Awaited<ReturnType<typeof apiClient.estimateBudget>> | null>(null);
  const [budgetBusy, setBudgetBusy] = useState(false);

  // Optimizer state
  const [optCity, setOptCity] = useState<'hyderabad' | 'singapore'>('hyderabad');
  const [optStops, setOptStops] = useState(OPTIMIZER_PRESETS.hyderabad);
  const [optPace, setOptPace] = useState<'relaxed' | 'moderate' | 'packed'>('moderate');
  const [optWet, setOptWet] = useState(false);
  const [optAccess, setOptAccess] = useState(false);
  const [optRes, setOptRes] = useState<Awaited<ReturnType<typeof apiClient.optimizeItinerary>> | null>(null);
  const [savedVersions, setSavedVersions] = useState<Array<{ id: string; label: string; destination: string; versionNumber: number }>>([]);

  // Price Intelligence state
  const [pMode, setPMode] = useState<'flight' | 'hotel' | 'train' | 'bus'>('flight');
  const [pDest, setPDest] = useState('Singapore');
  const [pTarget, setPTarget] = useState('22000');
  const [priceIntel, setPriceIntel] = useState<Awaited<ReturnType<typeof apiClient.getPriceIntelligence>> | null>(null);
  const [alerts, setAlerts] = useState<Array<{ id: string; mode: string; destination: string; targetAmount: string; currency: string; lastNote: string }>>([]);

  // Preferences state
  const [prefs, setPrefs] = useState<Record<string, string>>({
    travelStyle: 'cultural',
    preferredAccommodation: 'boutique hotel',
    preferredTransport: 'train',
    dietaryPreferences: 'no preference',
    preferredLanguage: 'en',
    accessibilityNeeds: 'none',
  });

  const loadConversations = useCallback(async () => {
    if (!isFirebaseAuthenticated) return;
    try {
      const r = await apiClient.listAiConversations();
      setConversations(r.conversations);
    } catch {
      // ignore if signed out
    }
  }, [isFirebaseAuthenticated]);

  useEffect(() => {
    void loadConversations();
    if (isFirebaseAuthenticated) {
      void apiClient.listItineraryVersions().then((r) => setSavedVersions(r.versions)).catch(() => {});
      void apiClient.listPriceAlerts().then((r) => setAlerts(r.alerts)).catch(() => {});
      void apiClient
        .getAiPreferences()
        .then((r) => {
          const next: Record<string, string> = {};
          for (const [k, v] of Object.entries(r.preferences)) {
            if (typeof v === 'string') next[k] = v;
          }
          if (Object.keys(next).length > 0) setPrefs((p) => ({ ...p, ...next }));
        })
        .catch(() => {});
    }
  }, [isFirebaseAuthenticated, loadConversations]);

  const openConversation = async (id: string) => {
    try {
      const r = await apiClient.getAiConversation(id);
      setActiveConvId(id);
      setMessages(
        r.messages.map((m) => ({
          id: m.id,
          role: m.role,
          content: m.content,
          toolsUsed: Array.isArray(m.toolsUsed)
            ? (m.toolsUsed as Array<{ toolName: string; durationMs?: number }>)
            : [],
        }))
      );
    } catch {
      showToast('Failed to load conversation.', 'error');
    }
  };

  const handleSendChat = async (textOverride?: string) => {
    const text = (textOverride ?? chatInput).trim();
    if (text.length < 2) return;
    setChatBusy(true);
    setChatInput('');

    try {
      if (isFirebaseAuthenticated) {
        let convId = activeConvId;
        if (!convId) {
          const created = await apiClient.createAiConversation(text.slice(0, 50));
          convId = created.conversation.id;
          setActiveConvId(convId);
        }
        const res = await apiClient.sendAiConversationMessage(convId, text);
        setMessages((prev) => [
          ...prev,
          { id: res.userMessage.id, role: 'user', content: res.userMessage.content },
          {
            id: res.assistantMessage.id,
            role: 'assistant',
            content: res.assistantMessage.content,
            ragSources: res.ragSources,
            toolsUsed: res.mcpToolsUsed,
          },
        ]);
        await loadConversations();
      } else {
        setMessages((prev) => [...prev, { id: `u-${Date.now()}`, role: 'user', content: text }]);
        const res = await apiClient.askMcpAssistant(text);
        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: 'assistant',
            content: res.reply,
            ragSources: res.ragSources,
            toolsUsed: res.mcpToolsUsed,
          },
        ]);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Assistant request failed.', 'error');
    } finally {
      setChatBusy(false);
    }
  };

  const handleVoiceInput = () => {
    const SR = (window as unknown as { SpeechRecognition?: new () => { lang: string; onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void; start: () => void }; webkitSpeechRecognition?: new () => { lang: string; onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void; start: () => void } }).SpeechRecognition
      ?? (window as unknown as { webkitSpeechRecognition?: new () => { lang: string; onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void; start: () => void } }).webkitSpeechRecognition;
    if (!SR) {
      showToast('Voice input is not supported in this browser.', 'info');
      return;
    }
    const rec = new SR();
    rec.lang = 'en-IN';
    rec.onresult = (e) => {
      const transcript = e.results[0]?.[0]?.transcript ?? '';
      if (transcript) setChatInput(transcript);
    };
    rec.start();
    showToast('Listening for voice prompt…', 'info');
  };

  return (
    <div className="bg-[#f7f9fc] min-h-screen pb-20">
      <div className="bg-[#0b1f3a] text-white py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-xs text-sky-200 font-medium flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" /> Phase 2 AI Intelligence Layer
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight mt-0.5">YatraSaathi AI Workspace</h1>
          </div>
          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            <span className="text-xs text-slate-200 border border-white/20 rounded-lg px-3 py-1.5">
              Gemini · PostgreSQL RAG · Official MCP
            </span>
            <Link
              to="/companion"
              className="text-xs font-medium text-sky-100 hover:text-white border border-sky-300/40 rounded-lg px-3 py-1.5 transition-colors"
            >
              Smart Companion →
            </Link>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-1.5 flex gap-1 overflow-x-auto no-scrollbar">
          {[
            { id: 'chat', label: 'AI Travel Chat', icon: MessageSquare },
            { id: 'budget', label: 'Budget Intelligence', icon: Wallet },
            { id: 'optimizer', label: 'Itinerary Optimizer', icon: Route },
            { id: 'prices', label: 'Price Alerts', icon: Bell },
            { id: 'preferences', label: 'Personalization', icon: Sliders },
          ].map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id as WorkspaceTab)}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium whitespace-nowrap cursor-pointer transition-colors ${
                tab === id ? 'bg-[#0b1f3a] text-white' : 'text-slate-600 hover:bg-slate-50 hover:text-[#0b1f3a]'
              }`}
            >
              <Icon className="w-4 h-4" />
              {label}
            </button>
          ))}
        </div>

        {/* CHAT TAB */}
        {tab === 'chat' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <aside className="lg:col-span-3 bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
              <Button
                size="sm"
                fullWidth
                onClick={() => {
                  setActiveConvId(null);
                  setMessages([]);
                }}
              >
                <Plus className="w-4 h-4 mr-1.5" /> New Conversation
              </Button>
              {!isFirebaseAuthenticated ? (
                <p className="text-xs text-slate-500">
                  Sign in to save, rename, and revisit your private conversation history across sessions.
                </p>
              ) : conversations.length === 0 ? (
                <p className="text-xs text-slate-500">No saved conversations yet.</p>
              ) : (
                <div className="space-y-1.5 max-h-96 overflow-y-auto">
                  {conversations.map((c) => (
                    <div
                      key={c.id}
                      className={`flex items-center justify-between gap-1 px-3 py-2 rounded-lg text-xs cursor-pointer ${
                        activeConvId === c.id ? 'bg-sky-50 text-[#0b1f3a] font-semibold' : 'hover:bg-slate-50 text-slate-700'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => void openConversation(c.id)}
                        className="truncate text-left flex-1 cursor-pointer"
                      >
                        {c.title}
                      </button>
                      <button
                        type="button"
                        aria-label="Delete conversation"
                        onClick={() => setConfirmDeleteConv(c.id)}
                        className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </aside>

            <section className="lg:col-span-9 bg-white rounded-2xl border border-slate-200 p-5 flex flex-col min-h-[480px] gap-4">
              {messages.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center text-center space-y-4 py-8">
                  <Sparkles className="w-8 h-8 text-[#1d4ed8]" />
                  <h2 className="text-lg font-bold text-[#0b1f3a]">Ask anything about your next trip</h2>
                  <div className="flex flex-wrap justify-center gap-2 max-w-xl">
                    {SUGGESTED_PROMPTS.map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => void handleSendChat(p)}
                        className="text-xs px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:border-[#1d4ed8] text-slate-700 cursor-pointer"
                      >
                        {p}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="flex-1 space-y-4 overflow-y-auto max-h-[460px] pr-1">
                  {messages.map((m) => (
                    <div
                      key={m.id}
                      className={`rounded-2xl p-4 text-sm space-y-2 ${
                        m.role === 'user'
                          ? 'bg-[#0b1f3a] text-white ml-auto max-w-[85%]'
                          : 'bg-slate-50 border border-slate-200 text-slate-800 mr-auto max-w-[90%]'
                      }`}
                    >
                      <p className="whitespace-pre-line leading-relaxed">{m.content}</p>
                      {m.role === 'assistant' && ((m.toolsUsed?.length ?? 0) > 0 || (m.ragSources?.length ?? 0) > 0) && (
                        <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-200 text-[10px]">
                          {m.toolsUsed?.map((t, idx) => (
                            <span key={idx} className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-sky-50 text-sky-800 border border-sky-200">
                              <Wrench className="w-2.5 h-2.5" /> {t.toolName}
                            </span>
                          ))}
                          {m.ragSources?.slice(0, 3).map((s, idx) => (
                            <span key={idx} className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white text-slate-600 border border-slate-200">
                              <BookOpen className="w-2.5 h-2.5" /> {s.title}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                  {chatBusy && <p className="text-xs text-slate-500">Thinking with RAG &amp; MCP tools…</p>}
                </div>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleSendChat();
                }}
                className="flex gap-2"
              >
                <input
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Plan a trip, check live weather, compare destinations…"
                  className="flex-1 px-4 py-2.5 text-sm rounded-xl border border-slate-300"
                />
                <Button type="button" variant="outline" onClick={handleVoiceInput} aria-label="Voice input">
                  <Mic className="w-4 h-4" />
                </Button>
                <Button type="submit" disabled={chatBusy || chatInput.trim().length < 2}>
                  <Send className="w-4 h-4 mr-1.5" /> Send
                </Button>
              </form>
            </section>
          </div>
        )}

        {/* BUDGET TAB */}
        {tab === 'budget' && (
          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
            <h2 className="text-lg font-bold text-[#0b1f3a]">Smart Travel Budget Calculator</h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 text-xs">
              <label className="space-y-1 col-span-2">
                <span className="font-semibold text-slate-700">Destination</span>
                <input value={bDest} onChange={(e) => setBDest(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300" />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-slate-700">Days</span>
                <input type="number" min={1} max={30} value={bDays} onChange={(e) => setBDays(Number(e.target.value))} className="w-full px-3 py-2 rounded-lg border border-slate-300" />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-slate-700">Adults</span>
                <input type="number" min={1} max={12} value={bAdults} onChange={(e) => setBAdults(Number(e.target.value))} className="w-full px-3 py-2 rounded-lg border border-slate-300" />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-slate-700">Children</span>
                <input type="number" min={0} max={10} value={bChildren} onChange={(e) => setBChildren(Number(e.target.value))} className="w-full px-3 py-2 rounded-lg border border-slate-300" />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-slate-700">Style</span>
                <select value={bStyle} onChange={(e) => setBStyle(e.target.value as typeof bStyle)} className="w-full px-2 py-2 rounded-lg border border-slate-300 bg-white">
                  {BUDGET_STYLES.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-slate-700">Currency</span>
                <select value={bCurrency} onChange={(e) => setBCurrency(e.target.value)} className="w-full px-2 py-2 rounded-lg border border-slate-300 bg-white">
                  {['INR', 'USD', 'EUR', 'GBP', 'SGD', 'JPY'].map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </label>
            </div>
            <div className="flex flex-wrap items-end gap-3 text-xs">
              <label className="space-y-1">
                <span className="font-semibold text-slate-700">Target Budget ({bCurrency})</span>
                <input value={bTarget} onChange={(e) => setBTarget(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-300 w-44" />
              </label>
              <Button
                disabled={budgetBusy}
                onClick={async () => {
                  setBudgetBusy(true);
                  try {
                    const est = await apiClient.estimateBudget({
                      destination: bDest,
                      days: bDays,
                      adults: bAdults,
                      children: bChildren,
                      style: bStyle,
                      currency: bCurrency,
                      targetBudget: Number(bTarget) > 0 ? Number(bTarget) : null,
                    });
                    setBudgetRes(est);
                  } catch {
                    showToast('Budget estimation failed.', 'error');
                  } finally {
                    setBudgetBusy(false);
                  }
                }}
              >
                {budgetBusy ? 'Calculating…' : 'Calculate Estimate'}
              </Button>
              {budgetRes && isFirebaseAuthenticated && (
                <Button
                  variant="outline"
                  onClick={async () => {
                    try {
                      await apiClient.saveBudgetScenario({
                        name: `${bDest} (${bStyle})`,
                        destination: budgetRes.destination,
                        days: budgetRes.days,
                        travelers: budgetRes.adults + budgetRes.children,
                        currency: budgetRes.currency,
                        style: budgetRes.style,
                        totalEstimated: budgetRes.totalEstimated,
                        breakdownJson: budgetRes.breakdown,
                        sourceLabel: budgetRes.fxSource,
                      });
                      showToast('Budget scenario saved.', 'success');
                    } catch {
                      showToast('Could not save scenario.', 'error');
                    }
                  }}
                >
                  <Save className="w-3.5 h-3.5 mr-1.5" /> Save Scenario
                </Button>
              )}
            </div>

            {budgetRes && (
              <div className="space-y-4 pt-3 border-t border-slate-100">
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-4">
                    <p className="text-xs text-slate-500">Total Estimated</p>
                    <p className="text-2xl font-mono font-bold text-[#0b1f3a]">{budgetRes.totalEstimated.toLocaleString()} {budgetRes.currency}</p>
                  </div>
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-4">
                    <p className="text-xs text-slate-500">Per Day</p>
                    <p className="text-xl font-mono font-bold text-[#0b1f3a]">{budgetRes.perDayEstimated.toLocaleString()} {budgetRes.currency}</p>
                  </div>
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-4">
                    <p className="text-xs text-slate-500">Per Person</p>
                    <p className="text-xl font-mono font-bold text-[#0b1f3a]">{budgetRes.perPersonEstimated.toLocaleString()} {budgetRes.currency}</p>
                  </div>
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-4">
                    <p className="text-xs text-slate-500">FX Source</p>
                    <p className="text-xs font-semibold text-slate-700 mt-1">{budgetRes.fxSource}</p>
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                  {Object.entries(budgetRes.breakdown).map(([k, v]) => (
                    <div key={k} className="rounded-lg border border-slate-200 px-3 py-2 flex justify-between">
                      <span className="text-slate-600 capitalize">{k.replace(/([A-Z])/g, ' $1')}</span>
                      <span className="font-mono font-semibold text-[#0b1f3a]">{v.toLocaleString()}</span>
                    </div>
                  ))}
                </div>
                {budgetRes.warnings.map((w, i) => (
                  <p key={i} className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 flex items-center gap-2">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" /> {w}
                  </p>
                ))}
                <p className="text-[11px] text-slate-500">{budgetRes.disclaimer}</p>
              </div>
            )}
          </div>
        )}

        {/* OPTIMIZER TAB */}
        {tab === 'optimizer' && (
          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-[#0b1f3a]">Geographic Itinerary Optimizer</h2>
              <div className="flex gap-2">
                <Button size="sm" variant={optCity === 'hyderabad' ? 'primary' : 'outline'} onClick={() => { setOptCity('hyderabad'); setOptStops(OPTIMIZER_PRESETS.hyderabad); setOptRes(null); }}>Hyderabad</Button>
                <Button size="sm" variant={optCity === 'singapore' ? 'primary' : 'outline'} onClick={() => { setOptCity('singapore'); setOptStops(OPTIMIZER_PRESETS.singapore); setOptRes(null); }}>Singapore</Button>
              </div>
            </div>
            <div className="flex flex-wrap gap-4 text-xs items-center">
              <select value={optPace} onChange={(e) => setOptPace(e.target.value as typeof optPace)} className="px-3 py-2 rounded-lg border border-slate-300 bg-white">
                <option value="relaxed">Relaxed pace</option>
                <option value="moderate">Moderate pace</option>
                <option value="packed">Packed pace</option>
              </select>
              <label className="flex items-center gap-1.5"><input type="checkbox" checked={optWet} onChange={(e) => setOptWet(e.target.checked)} /> Wet weather alert</label>
              <label className="flex items-center gap-1.5"><input type="checkbox" checked={optAccess} onChange={(e) => setOptAccess(e.target.checked)} /> Accessibility required</label>
              <Button
                size="sm"
                onClick={async () => {
                  try {
                    const r = await apiClient.optimizeItinerary({ stops: optStops, pace: optPace, wetWeather: optWet, accessibilityRequired: optAccess });
                    setOptRes(r);
                  } catch {
                    showToast('Optimization failed.', 'error');
                  }
                }}
              >
                Optimize Stop Order
              </Button>
              {optRes && isFirebaseAuthenticated && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={async () => {
                    try {
                      await apiClient.saveItineraryVersion({
                        label: `${optCity} optimized (${optPace})`,
                        destination: optCity,
                        daysCount: 1,
                        estimatedCostInr: 0,
                        optimizationSummary: optRes.recommendations[0] ?? 'Optimized stop order',
                        scheduleJson: optRes.optimizedOrder as unknown as Array<Record<string, unknown>>,
                      });
                      const list = await apiClient.listItineraryVersions();
                      setSavedVersions(list.versions);
                      showToast('Itinerary version saved.', 'success');
                    } catch {
                      showToast('Could not save version.', 'error');
                    }
                  }}
                >
                  Save Version
                </Button>
              )}
            </div>
            {optRes && (
              <div className="space-y-3 pt-2 border-t border-slate-100">
                <div className="flex flex-wrap gap-4 text-xs">
                  <span>Original: <strong>{optRes.originalDistanceKm} km</strong></span>
                  <span>Optimized: <strong>{optRes.optimizedDistanceKm} km</strong></span>
                  <span className="text-emerald-700 font-semibold">Saved: {optRes.distanceSavedKm} km</span>
                  <span>Transit: ~<strong>{optRes.estimatedTransitMins} min</strong></span>
                </div>
                <ol className="space-y-1.5 text-sm">
                  {optRes.optimizedOrder.map((s, idx) => (
                    <li key={s.id} className="px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 flex justify-between">
                      <span><strong>{idx + 1}.</strong> {s.name}</span>
                      <span className="text-xs text-slate-500">{s.category} · {s.durationMins} min</span>
                    </li>
                  ))}
                </ol>
                {optRes.recommendations.map((rec, i) => (
                  <p key={i} className="text-xs text-slate-700 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> {rec}
                  </p>
                ))}
                <p className="text-[11px] text-slate-500">{optRes.disclaimer}</p>
              </div>
            )}
            {savedVersions.length > 0 && (
              <div className="pt-3 border-t border-slate-100 space-y-1">
                <p className="text-xs font-bold text-slate-500 uppercase">Saved Versions</p>
                {savedVersions.slice(0, 4).map((v) => (
                  <p key={v.id} className="text-xs text-slate-700">v{v.versionNumber} · {v.label} ({v.destination})</p>
                ))}
              </div>
            )}
          </div>
        )}

        {/* PRICE ALERTS TAB */}
        {tab === 'prices' && (
          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
            <h2 className="text-lg font-bold text-[#0b1f3a]">Price Intelligence &amp; Alerts</h2>
            <div className="flex flex-wrap gap-2 text-xs">
              <select value={pMode} onChange={(e) => setPMode(e.target.value as typeof pMode)} className="px-3 py-2 rounded-lg border border-slate-300 bg-white">
                <option value="flight">Flight</option>
                <option value="hotel">Hotel</option>
                <option value="train">Train</option>
                <option value="bus">Bus</option>
              </select>
              <input value={pDest} onChange={(e) => setPDest(e.target.value)} placeholder="Destination" className="px-3 py-2 rounded-lg border border-slate-300" />
              <Button size="sm" variant="outline" onClick={async () => {
                const r = await apiClient.getPriceIntelligence(pMode, pDest);
                setPriceIntel(r);
              }}>Check Observed Trend</Button>
              {isFirebaseAuthenticated && (
                <>
                  <input value={pTarget} onChange={(e) => setPTarget(e.target.value)} placeholder="Target INR" className="px-3 py-2 rounded-lg border border-slate-300 w-32" />
                  <Button size="sm" onClick={async () => {
                    try {
                      await apiClient.createPriceAlert({ mode: pMode, destination: pDest, targetAmount: Number(pTarget) || 20000, currency: 'INR' });
                      const list = await apiClient.listPriceAlerts();
                      setAlerts(list.alerts);
                      showToast('Price alert saved.', 'success');
                    } catch {
                      showToast('Failed to save alert.', 'error');
                    }
                  }}>Create Alert</Button>
                </>
              )}
            </div>
            {priceIntel && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-xs text-amber-900">
                <strong>Observations: {priceIntel.observationCount}</strong> ({priceIntel.verifiedLiveCount} verified live). {priceIntel.honestNotice}
              </div>
            )}
            {alerts.length > 0 && (
              <div className="divide-y divide-slate-100">
                {alerts.map((a) => (
                  <div key={a.id} className="py-2.5 flex items-center justify-between text-xs">
                    <div>
                      <p className="font-semibold text-[#0b1f3a] capitalize">{a.mode} to {a.destination} ≤ {Number(a.targetAmount).toLocaleString()} {a.currency}</p>
                      <p className="text-slate-500">{a.lastNote}</p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await apiClient.deletePriceAlert(a.id);
                        setAlerts((prev) => prev.filter((x) => x.id !== a.id));
                      }}
                      className="text-rose-600 p-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* PREFERENCES TAB */}
        {tab === 'preferences' && (
          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
            <h2 className="text-lg font-bold text-[#0b1f3a]">Personalization Preferences</h2>
            {!isFirebaseAuthenticated ? (
              <p className="text-sm text-slate-600">Sign in to store and manage your personal AI travel preferences securely.</p>
            ) : (
              <>
                <div className="grid sm:grid-cols-2 gap-3 text-xs">
                  {Object.entries(prefs).map(([k, v]) => (
                    <label key={k} className="space-y-1">
                      <span className="font-semibold text-slate-700 capitalize">{k.replace(/([A-Z])/g, ' $1')}</span>
                      <input
                        value={v ?? ''}
                        onChange={(e) => setPrefs((p) => ({ ...p, [k]: e.target.value }))}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300"
                      />
                    </label>
                  ))}
                </div>
                <Button
                  size="sm"
                  onClick={async () => {
                    await apiClient.saveAiPreferences(prefs);
                    showToast('Personalization preferences saved.', 'success');
                  }}
                >
                  Save Preferences
                </Button>
              </>
            )}
          </div>
        )}
      </div>

      {confirmDeleteConv && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-sm w-full p-5 space-y-4 shadow-xl">
            <h3 className="text-base font-bold text-[#0b1f3a]">Delete Conversation?</h3>
            <p className="text-xs text-slate-600">This permanently removes this chat history from your account.</p>
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setConfirmDeleteConv(null)}>Cancel</Button>
              <Button
                size="sm"
                onClick={async () => {
                  const id = confirmDeleteConv;
                  setConfirmDeleteConv(null);
                  await apiClient.deleteAiConversation(id);
                  if (activeConvId === id) { setActiveConvId(null); setMessages([]); }
                  await loadConversations();
                  showToast('Conversation deleted.', 'success');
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
