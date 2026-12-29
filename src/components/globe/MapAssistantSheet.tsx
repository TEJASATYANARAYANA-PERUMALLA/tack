import React, { useState } from 'react';
import {
  Bot,
  Compass,
  Loader2,
  MapPin,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import { globe3dApi } from '../../services/globe3dApi';
import type { MapAssistantAction, MapAssistantResponseDTO } from '../../utils/map3dTypes';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  meta?: string;
  sources?: MapAssistantResponseDTO['sources'];
  actions?: MapAssistantAction[];
}

interface MapAssistantSheetProps {
  open: boolean;
  isDark: boolean;
  activeCenter: { lat: number; lng: number; name?: string } | null;
  onClose: () => void;
  onExecuteAction: (action: MapAssistantAction) => void;
}

const SUGGESTIONS = [
  'Fly to Singapore in 3D',
  'Show famous temples in Hyderabad',
  'Zoom back out to the 3D globe',
  'Find attractions near New Delhi',
];

export function MapAssistantSheet({
  open,
  isDark,
  activeCenter,
  onClose,
  onExecuteAction,
}: MapAssistantSheetProps) {
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Ask me about verified cities, temples, landmarks, or say "Fly to London in 3D". Answers are grounded in YatraSaathi’s PostgreSQL knowledge base.',
      meta: 'Grounded RAG + Validated Map Tools',
    },
  ]);

  if (!open) return null;

  const surface = isDark
    ? 'bg-slate-900/95 border-slate-700/80 text-slate-100'
    : 'bg-white/97 border-slate-200 text-slate-900';
  const divider = isDark ? 'border-slate-800' : 'border-slate-100';
  const muted = isDark ? 'text-slate-400' : 'text-slate-500';

  const submitPrompt = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || loading) return;
    setError(null);
    setInput('');
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed,
    };
    setMessages((prev) => [...prev, userMsg]);
    setLoading(true);
    try {
      const res = await globe3dApi.askAssistant({
        message: trimmed,
        activeCenter,
      });
      const assistantMsg: ChatMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        text: res.reply,
        meta: res.ragNote,
        sources: res.sources,
        actions: res.actions,
      };
      setMessages((prev) => [...prev, assistantMsg]);
      // Automatically execute safe read/view actions returned by the server
      for (const act of res.actions) {
        onExecuteAction(act);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Assistant request failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <aside
      data-testid="map-assistant-sheet"
      aria-label="Grounded 3D Map AI Assistant"
      className={`absolute left-3 sm:left-4 bottom-20 sm:bottom-16 z-30 w-[calc(100%-1.5rem)] max-w-md max-h-[62vh] rounded-2xl border shadow-2xl backdrop-blur-md flex flex-col overflow-hidden ${surface}`}
    >
      <div className={`px-4 py-3 border-b flex items-center justify-between ${divider}`}>
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-[#1d4ed8] text-white flex items-center justify-center">
            <Bot className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-xs font-semibold">3D Map Assistant</h2>
            <p className={`text-[10px] ${muted}`}>Verified RAG · Zero-cost map tools</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close AI assistant"
          className={`p-1 rounded-lg cursor-pointer ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
        {messages.map((m) => (
          <div
            key={m.id}
            className={`rounded-xl px-3 py-2 text-xs leading-relaxed ${
              m.role === 'user'
                ? 'bg-[#1d4ed8] text-white ml-8'
                : isDark
                ? 'bg-slate-800 text-slate-100 mr-4'
                : 'bg-slate-100 text-slate-900 mr-4'
            }`}
          >
            <p className="whitespace-pre-wrap">{m.text}</p>
            {m.sources && m.sources.length > 0 && (
              <div className="mt-2 pt-1.5 border-t border-slate-500/20 flex flex-wrap gap-1">
                {m.sources.slice(0, 4).map((src, i) => (
                  <button
                    key={`${src.title}-${i}`}
                    type="button"
                    onClick={() => {
                      if (typeof src.lat === 'number' && typeof src.lng === 'number') {
                        onExecuteAction({
                          type: 'set_view_city',
                          name: src.title,
                          lat: src.lat,
                          lng: src.lng,
                          dimension: '3d',
                        });
                      }
                    }}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-medium cursor-pointer ${
                      isDark
                        ? 'bg-slate-900/70 text-blue-300 hover:bg-slate-900'
                        : 'bg-white text-blue-700 hover:bg-blue-50'
                    }`}
                  >
                    <MapPin className="w-2.5 h-2.5" />
                    {src.title}
                  </button>
                ))}
              </div>
            )}
            {m.meta && <p className={`text-[10px] mt-1 ${muted}`}>{m.meta}</p>}
          </div>
        ))}

        {messages.length <= 1 && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {SUGGESTIONS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => void submitPrompt(s)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-medium cursor-pointer transition-colors ${
                  isDark
                    ? 'border-slate-700 hover:bg-slate-800 text-slate-200'
                    : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                }`}
              >
                <Sparkles className="w-3 h-3 text-blue-500" />
                {s}
              </button>
            ))}
          </div>
        )}

        {error && (
          <p className="text-[11px] text-amber-600 dark:text-amber-400 px-1">{error}</p>
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submitPrompt(input);
        }}
        className={`p-2.5 border-t flex items-center gap-2 ${divider}`}
      >
        <Compass className={`w-4 h-4 shrink-0 ${muted}`} />
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about places, temples, or routes..."
          aria-label="Ask the 3D Map Assistant"
          className={`flex-1 bg-transparent text-xs outline-none ${
            isDark ? 'text-white placeholder:text-slate-400' : 'text-slate-900 placeholder:text-slate-500'
          }`}
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          aria-label="Send message"
          className="w-8 h-8 rounded-lg bg-[#1d4ed8] hover:bg-[#1e40af] disabled:opacity-40 text-white flex items-center justify-center shrink-0 cursor-pointer"
        >
          {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
        </button>
      </form>
    </aside>
  );
}
