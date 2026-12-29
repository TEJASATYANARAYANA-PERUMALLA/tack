import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Mic,
  MicOff,
  X,
  PhoneOff,
  Volume2,
  Square,
  Send,
  History,
  Trash2,
  MessageSquare,
  AlertCircle,
  RefreshCw,
  Globe,
  ShieldCheck,
  Loader2,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { apiClient, ApiError } from '../../services/apiClient';
import {
  Pcm24kPlayer,
  classifyMicrophoneError,
  downsampleTo16kHz,
  float32ToPcm16Base64,
} from '../../lib/audioStream';
import {
  MAX_CLIENT_AUTO_RETRIES,
  SpeechActivityGate,
  computeClientRetryDelayMs,
  formatCountdown,
  normalizeVoiceClientError,
  type ClientVoiceErrorInfo,
} from '../../utils/voiceReliability';

type VoiceStatus =
  | 'idle'
  | 'connecting'
  | 'listening'
  | 'understanding'
  | 'processing'
  | 'speaking'
  | 'reconnecting'
  | 'error'
  | 'disconnected';

interface TranscriptEntry {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  modality: 'voice' | 'text';
  toolsUsed?: Array<{ name: string; status: string }>;
}

interface VoiceLanguage {
  code: string;
  label: string;
  nativeLabel: string;
}

interface SavedVoiceSession {
  id: string;
  language: string;
  model: string;
  status: string;
  durationSeconds: number;
  transcript: Array<{ role: 'user' | 'assistant'; text: string; timestamp: string }>;
  startedAt: string;
  endedAt: string | null;
}

const DEFAULT_LANGUAGES: VoiceLanguage[] = [
  { code: 'auto', label: 'Auto-detect', nativeLabel: 'Auto (Multi-lingual)' },
  { code: 'en', label: 'English', nativeLabel: 'English' },
  { code: 'te', label: 'Telugu', nativeLabel: 'తెలుగు' },
  { code: 'hi', label: 'Hindi', nativeLabel: 'हिन्दी' },
  { code: 'ta', label: 'Tamil', nativeLabel: 'தமிழ்' },
  { code: 'kn', label: 'Kannada', nativeLabel: 'ಕನ್ನಡ' },
  { code: 'ml', label: 'Malayalam', nativeLabel: 'മലയാളം' },
  { code: 'mr', label: 'Marathi', nativeLabel: 'मराठी' },
  { code: 'bn', label: 'Bengali', nativeLabel: 'বাংলা' },
];

const STATUS_META: Record<VoiceStatus, { label: string; dot: string; text: string }> = {
  idle: { label: 'Ready', dot: 'bg-slate-400', text: 'text-slate-600' },
  connecting: { label: 'Connecting...', dot: 'bg-amber-500 animate-pulse', text: 'text-amber-700' },
  listening: { label: 'Listening...', dot: 'bg-emerald-500 animate-pulse', text: 'text-emerald-700' },
  understanding: { label: 'Understanding...', dot: 'bg-[#1d4ed8] animate-pulse', text: 'text-[#1d4ed8]' },
  processing: { label: 'Processing...', dot: 'bg-indigo-500 animate-pulse', text: 'text-indigo-700' },
  speaking: { label: 'Speaking...', dot: 'bg-sky-500 animate-pulse', text: 'text-sky-700' },
  reconnecting: { label: 'Reconnecting...', dot: 'bg-amber-500 animate-pulse', text: 'text-amber-700' },
  error: { label: 'Unavailable', dot: 'bg-red-500', text: 'text-red-700' },
  disconnected: { label: 'Disconnected', dot: 'bg-slate-400', text: 'text-slate-600' },
};

export function VoiceAssistantPanel() {
  const { voicePanelOpen, setVoicePanelOpen, isFirebaseAuthenticated, openAuthModal, showToast } = useApp();

  const [tab, setTab] = useState<'voice' | 'text' | 'history'>('voice');
  const [status, setStatus] = useState<VoiceStatus>('idle');
  const [languages, setLanguages] = useState<VoiceLanguage[]>(DEFAULT_LANGUAGES);
  const [selectedLanguage, setSelectedLanguage] = useState<string>('auto');
  const [serverConfigured, setServerConfigured] = useState<boolean>(true);
  const [privacyNotice, setPrivacyNotice] = useState<string>(
    'Raw microphone audio is streamed live and never stored. Only session metadata and optional text transcripts are saved.'
  );
  const [muted, setMuted] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [errorInfo, setErrorInfo] = useState<ClientVoiceErrorInfo | null>(null);
  const [retryCountdownSeconds, setRetryCountdownSeconds] = useState<number>(0);
  const [retryAttemptDisplay, setRetryAttemptDisplay] = useState<number>(0);
  const [activeTool, setActiveTool] = useState<string | null>(null);

  const [messages, setMessages] = useState<TranscriptEntry[]>([]);
  const [liveUserDraft, setLiveUserDraft] = useState('');
  const [liveAssistantDraft, setLiveAssistantDraft] = useState('');

  const [textInput, setTextInput] = useState('');
  const [textLoading, setTextLoading] = useState(false);
  const [agentSessionId, setAgentSessionId] = useState<string | undefined>(undefined);

  const [historySessions, setHistorySessions] = useState<SavedVoiceSession[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const inputAudioCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const playerRef = useRef<Pcm24kPlayer | null>(null);
  const mutedRef = useRef(false);
  const statusRef = useRef<VoiceStatus>('idle');
  const startLockRef = useRef(false);
  const connectAttemptIdRef = useRef(0);
  const hasSessionErrorRef = useRef(false);
  const retryIntervalRef = useRef<number | null>(null);
  const autoRetryAttemptRef = useRef(0);
  const speechGateRef = useRef(new SpeechActivityGate({ threshold: 0.008, hangoverFrames: 4 }));
  const scrollEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, liveUserDraft, liveAssistantDraft, tab]);

  // Fetch non-secret server Voice AI config when panel opens
  useEffect(() => {
    if (!voicePanelOpen) return;
    let cancelled = false;
    apiClient
      .getVoiceConfig()
      .then((cfg) => {
        if (cancelled) return;
        setServerConfigured(cfg.configured);
        if (cfg.languages?.length) setLanguages(cfg.languages);
        if (cfg.audioPrivacyNotice) setPrivacyNotice(cfg.audioPrivacyNotice);
      })
      .catch(() => {
        // Keep defaults visible
      });
    return () => {
      cancelled = true;
    };
  }, [voicePanelOpen]);

  const loadHistory = useCallback(async () => {
    if (!isFirebaseAuthenticated) {
      setHistorySessions([]);
      return;
    }
    setHistoryLoading(true);
    try {
      const res = await apiClient.getVoiceSessions();
      setHistorySessions(res.sessions ?? []);
    } catch {
      // Non-fatal
    } finally {
      setHistoryLoading(false);
    }
  }, [isFirebaseAuthenticated]);

  useEffect(() => {
    if (voicePanelOpen && tab === 'history') {
      void loadHistory();
    }
  }, [voicePanelOpen, tab, loadHistory]);

  const clearRetryTimers = useCallback(() => {
    if (retryIntervalRef.current !== null) {
      window.clearInterval(retryIntervalRef.current);
      retryIntervalRef.current = null;
    }
    setRetryCountdownSeconds(0);
    setRetryAttemptDisplay(0);
  }, []);

  const teardownMediaAndSocket = useCallback(
    (nextStatus: VoiceStatus = 'idle', options?: { cancelPendingStart?: boolean; keepRetryTimer?: boolean }) => {
      if (options?.cancelPendingStart !== false) {
        connectAttemptIdRef.current += 1;
        startLockRef.current = false;
      }
      if (!options?.keepRetryTimer) {
        clearRetryTimers();
      }
      speechGateRef.current.reset();

      if (processorRef.current) {
        try {
          processorRef.current.disconnect();
        } catch {
          // ignore
        }
        processorRef.current.onaudioprocess = null;
        processorRef.current = null;
      }
      if (inputAudioCtxRef.current && inputAudioCtxRef.current.state !== 'closed') {
        void inputAudioCtxRef.current.close().catch(() => {});
      }
      inputAudioCtxRef.current = null;

      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((track) => track.stop());
        mediaStreamRef.current = null;
      }

      if (playerRef.current) {
        playerRef.current.close();
        playerRef.current = null;
      }

      if (wsRef.current) {
        const ws = wsRef.current;
        wsRef.current = null;
        try {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'end' }));
          }
          ws.close(1000, 'USER_ENDED');
        } catch {
          // ignore
        }
      }

      setActiveTool(null);
      setLiveUserDraft('');
      setLiveAssistantDraft('');
      setStatus(nextStatus);
    },
    [clearRetryTimers]
  );

  // Cleanup when panel closes, unmounts, or page refreshes
  useEffect(() => {
    if (!voicePanelOpen && (wsRef.current || startLockRef.current || retryIntervalRef.current !== null)) {
      teardownMediaAndSocket('idle');
    }
  }, [voicePanelOpen, teardownMediaAndSocket]);

  useEffect(() => {
    const handleBeforeUnload = () => {
      teardownMediaAndSocket('idle');
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      teardownMediaAndSocket('idle');
    };
  }, [teardownMediaAndSocket]);

  const handleInterrupt = useCallback(() => {
    playerRef.current?.interrupt();
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      setStatus('listening');
    }
  }, []);

  const handleLanguageChange = (newLang: string) => {
    setSelectedLanguage(newLang);
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'language', language: newLang }));
    }
  };

  const scheduleBoundedRetry = useCallback(
    (info: ClientVoiceErrorInfo, triggerFn: () => void) => {
      clearRetryTimers();
      if (!info.retryable || info.isDailyQuota) {
        return;
      }

      // Compute backoff delay with jitter for automatic retry (strictly bounded)
      const nextAttempt = autoRetryAttemptRef.current;
      const delayMs = computeClientRetryDelayMs({
        attempt: nextAttempt,
        retryable: info.retryable,
        isDailyQuota: info.isDailyQuota,
        retryAfterSeconds: info.retryAfterSeconds,
        maxRetries: MAX_CLIENT_AUTO_RETRIES,
      });

      const willAutoRetry = delayMs !== null;
      const initialSeconds = willAutoRetry
        ? Math.max(1, Math.ceil(delayMs / 1000))
        : info.retryAfterSeconds && info.retryAfterSeconds > 0
        ? Math.ceil(info.retryAfterSeconds)
        : 0;

      if (initialSeconds <= 0) return;

      if (willAutoRetry) {
        autoRetryAttemptRef.current = nextAttempt + 1;
        setRetryAttemptDisplay(nextAttempt + 1);
      } else {
        setRetryAttemptDisplay(0);
      }

      let remaining = initialSeconds;
      setRetryCountdownSeconds(remaining);

      retryIntervalRef.current = window.setInterval(() => {
        remaining -= 1;
        if (remaining <= 0) {
          clearRetryTimers();
          if (willAutoRetry && statusRef.current === 'error') {
            triggerFn();
          }
          return;
        }
        setRetryCountdownSeconds(remaining);
      }, 1000);
    },
    [clearRetryTimers]
  );

  const startVoiceConversation = useCallback(
    async (options?: { isAutoRetry?: boolean }) => {
      // Synchronous lock prevents duplicate requests from double-clicks or rapid re-renders
      if (startLockRef.current) return;
      if (
        wsRef.current &&
        (wsRef.current.readyState === WebSocket.OPEN ||
          wsRef.current.readyState === WebSocket.CONNECTING)
      ) {
        return;
      }
      if (!options?.isAutoRetry && retryCountdownSeconds > 0) {
        return;
      }

      clearRetryTimers();
      if (!options?.isAutoRetry) {
        autoRetryAttemptRef.current = 0;
      }

      setErrorMsg(null);
      setErrorInfo(null);
      hasSessionErrorRef.current = false;

      if (!isFirebaseAuthenticated) {
        openAuthModal('login');
        return;
      }
      if (!serverConfigured) {
        const cfgErr = normalizeVoiceClientError({
          code: 'NOT_CONFIGURED',
          status: 503,
          retryable: false,
        });
        setErrorInfo(cfgErr);
        setErrorMsg(cfgErr.message);
        setStatus('error');
        return;
      }
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setErrorMsg('Live microphone access is not supported in this browser. Please switch to Text chat.');
        setStatus('error');
        return;
      }

      startLockRef.current = true;
      const attemptId = ++connectAttemptIdRef.current;
      setStatus(options?.isAutoRetry ? 'reconnecting' : 'connecting');
      setMuted(false);
      speechGateRef.current.reset();

      // 1. Explicitly request microphone permission only on user gesture
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
      } catch (err) {
        if (connectAttemptIdRef.current !== attemptId) return;
        startLockRef.current = false;
        const classified = classifyMicrophoneError(err);
        setErrorMsg(classified.message);
        setErrorInfo(null);
        setStatus('error');
        return;
      }

      // Guard against Stop/Close while getUserMedia prompt was open
      if (connectAttemptIdRef.current !== attemptId) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      mediaStreamRef.current = stream;

      // 2. Mint single-use short-lived WebSocket ticket from our authenticated backend
      let ticketData: Awaited<ReturnType<typeof apiClient.createVoiceSession>>;
      try {
        ticketData = await apiClient.createVoiceSession(selectedLanguage);
      } catch (err) {
        stream.getTracks().forEach((t) => t.stop());
        if (mediaStreamRef.current === stream) mediaStreamRef.current = null;
        if (connectAttemptIdRef.current !== attemptId) return;
        startLockRef.current = false;

        const normalized =
          err instanceof ApiError
            ? normalizeVoiceClientError({
                status: err.status,
                code: err.code,
                message: err.message,
                retryable: err.retryable,
                isDailyQuota: err.isDailyQuota,
                retryAfterSeconds: err.retryAfterSeconds,
                requestId: err.requestId,
              })
            : normalizeVoiceClientError({
                message: err instanceof Error ? err.message : 'Network error',
              });

        setErrorInfo(normalized);
        setErrorMsg(normalized.message);
        setStatus('error');
        if (normalized.retryable && !normalized.isDailyQuota) {
          scheduleBoundedRetry(normalized, () => {
            void startVoiceConversation({ isAutoRetry: true });
          });
        }
        return;
      }

      // Guard against Stop/Close while ticket request was in flight
      if (connectAttemptIdRef.current !== attemptId) {
        stream.getTracks().forEach((t) => t.stop());
        if (mediaStreamRef.current === stream) mediaStreamRef.current = null;
        return;
      }

      if (ticketData.agentSessionId) {
        setAgentSessionId((prev) => prev ?? ticketData.agentSessionId);
      }

      // 3. Open WebSocket bridge to our backend (/api/voice/live) — GEMINI_API_KEY stays server-side
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}${ticketData.wsPath}?ticket=${encodeURIComponent(
        ticketData.ticket
      )}`;

      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;
      startLockRef.current = false;

      const player = new Pcm24kPlayer((isSpeaking) => {
        if (wsRef.current !== ws) return;
        if (isSpeaking) {
          setStatus('speaking');
        } else if (ws.readyState === WebSocket.OPEN && !hasSessionErrorRef.current) {
          setStatus('listening');
        }
      });
      playerRef.current = player;

      let userBuf = '';
      let assistantBuf = '';

      const commitUser = () => {
        const text = userBuf.trim();
        userBuf = '';
        setLiveUserDraft('');
        if (!text) return;
        setMessages((prev) => [
          ...prev,
          {
            id: `u-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            role: 'user',
            text,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            modality: 'voice',
          },
        ]);
      };

      const commitAssistant = () => {
        const text = assistantBuf.trim();
        assistantBuf = '';
        setLiveAssistantDraft('');
        if (!text) return;
        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            role: 'assistant',
            text,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            modality: 'voice',
          },
        ]);
      };

      ws.onopen = () => {
        if (wsRef.current !== ws) return;
        try {
          const AudioCtx =
            window.AudioContext ||
            (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
          const inputCtx = new AudioCtx({ sampleRate: 16000 });
          inputAudioCtxRef.current = inputCtx;
          const source = inputCtx.createMediaStreamSource(stream);
          const processor = inputCtx.createScriptProcessor(4096, 1, 1);
          processorRef.current = processor;

          source.connect(processor);
          processor.connect(inputCtx.destination);

          processor.onaudioprocess = (event) => {
            if (
              mutedRef.current ||
              wsRef.current !== ws ||
              ws.readyState !== WebSocket.OPEN ||
              ws.bufferedAmount > 256 * 1024
            ) {
              return;
            }
            const raw = event.inputBuffer.getChannelData(0);
            if (!speechGateRef.current.shouldSend(raw)) {
              return;
            }
            const samples16k = downsampleTo16kHz(raw, inputCtx.sampleRate);
            const base64 = float32ToPcm16Base64(samples16k);
            ws.send(JSON.stringify({ type: 'audio', audio: base64 }));
          };
        } catch (err) {
          hasSessionErrorRef.current = true;
          setErrorMsg(
            err instanceof Error
              ? `Audio capture initialization failed: ${err.message}`
              : 'Audio capture could not be initialized.'
          );
          teardownMediaAndSocket('error');
        }
      };

      ws.onmessage = (event) => {
        if (wsRef.current !== ws) return;
        try {
          const msg = JSON.parse(event.data as string) as {
            type: string;
            status?: VoiceStatus | number;
            reason?: string;
            data?: string;
            fullText?: string;
            name?: string;
            state?: string;
            code?: string;
            retryable?: boolean;
            isDailyQuota?: boolean;
            retryAfterSeconds?: number | null;
            requestId?: string | null;
            message?: string;
          };

          switch (msg.type) {
            case 'status':
              if (typeof msg.status === 'string') {
                if (msg.status === 'listening') {
                  autoRetryAttemptRef.current = 0;
                }
                if (!hasSessionErrorRef.current || msg.status === 'listening') {
                  setStatus(msg.status);
                }
              }
              if (msg.reason) setErrorMsg(msg.reason);
              break;
            case 'input_transcript':
              userBuf = msg.fullText ?? userBuf;
              setLiveUserDraft(userBuf);
              break;
            case 'output_transcript':
              if (userBuf.trim()) commitUser();
              assistantBuf = msg.fullText ?? assistantBuf;
              setLiveAssistantDraft(assistantBuf);
              break;
            case 'audio':
              if (msg.data) player.enqueueBase64(msg.data);
              break;
            case 'interrupted':
              player.interrupt();
              commitAssistant();
              break;
            case 'tool_call':
              setActiveTool(msg.state === 'running' ? msg.name ?? null : null);
              if (msg.state === 'running') setStatus('processing');
              break;
            case 'turn_complete':
              commitUser();
              commitAssistant();
              break;
            case 'error': {
              hasSessionErrorRef.current = true;
              const httpStatus =
                typeof msg.status === 'number'
                  ? msg.status
                  : msg.code === 'RATE_LIMIT_TEMP' || msg.code === 'QUOTA_EXHAUSTED_DAILY'
                  ? 429
                  : null;
              const normalized = normalizeVoiceClientError({
                status: httpStatus,
                code: msg.code,
                message: msg.message,
                retryable: msg.retryable,
                isDailyQuota: msg.isDailyQuota,
                retryAfterSeconds: msg.retryAfterSeconds,
                requestId: msg.requestId,
              });
              setErrorInfo(normalized);
              setErrorMsg(normalized.message);
              setStatus('error');
              if (normalized.retryable && !normalized.isDailyQuota) {
                scheduleBoundedRetry(normalized, () => {
                  void startVoiceConversation({ isAutoRetry: true });
                });
              }
              break;
            }
            default:
              break;
          }
        } catch {
          // Ignore malformed event
        }
      };

      ws.onerror = () => {
        if (wsRef.current !== ws) return;
        hasSessionErrorRef.current = true;
        const netErr = normalizeVoiceClientError({
          code: 'NETWORK_ERROR',
          retryable: true,
        });
        setErrorInfo((prev) => prev ?? netErr);
        setErrorMsg((prev) => prev ?? netErr.message);
      };

      ws.onclose = () => {
        commitUser();
        commitAssistant();
        if (wsRef.current === ws) {
          teardownMediaAndSocket(hasSessionErrorRef.current ? 'error' : 'disconnected', {
            keepRetryTimer: hasSessionErrorRef.current,
          });
        }
      };
    },
    [
      clearRetryTimers,
      isFirebaseAuthenticated,
      openAuthModal,
      retryCountdownSeconds,
      scheduleBoundedRetry,
      selectedLanguage,
      serverConfigured,
      teardownMediaAndSocket,
    ]
  );

  const handleSendText = async (e: React.FormEvent) => {
    e.preventDefault();
    const prompt = textInput.trim();
    if (!prompt || textLoading) return;
    setErrorMsg(null);

    if (!isFirebaseAuthenticated) {
      setErrorMsg('Please sign in with Google or email to chat with YatraSaathi AI.');
      return;
    }

    setTextInput('');
    const userMsg: TranscriptEntry = {
      id: `tu-${Date.now()}`,
      role: 'user',
      text: prompt,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      modality: 'text',
    };
    setMessages((prev) => [...prev, userMsg]);
    setTextLoading(true);

    try {
      const res = await apiClient.sendAgentChat({
        sessionId: agentSessionId,
        message: prompt,
        language: selectedLanguage,
      });
      setAgentSessionId(res.sessionId);
      setMessages((prev) => [
        ...prev,
        {
          id: `ta-${Date.now()}`,
          role: 'assistant',
          text: res.reply,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          modality: 'text',
          toolsUsed: res.toolsUsed,
        },
      ]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not send message. Please try again.');
    } finally {
      setTextLoading(false);
    }
  };

  const handleClearHistory = async () => {
    if (!isFirebaseAuthenticated) return;
    try {
      await apiClient.clearVoiceSessions();
      setHistorySessions([]);
      showToast('Voice conversation history cleared.', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not clear history.', 'error');
    }
  };

  const handleDeleteSession = async (id: string) => {
    try {
      await apiClient.deleteVoiceSession(id);
      setHistorySessions((prev) => prev.filter((s) => s.id !== id));
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not delete session.', 'error');
    }
  };

  if (!voicePanelOpen) return null;

  const isActive =
    status === 'connecting' ||
    status === 'reconnecting' ||
    status === 'listening' ||
    status === 'understanding' ||
    status === 'processing' ||
    status === 'speaking';
  const isRetryDisabled =
    isActive ||
    startLockRef.current ||
    retryCountdownSeconds > 0 ||
    Boolean(errorInfo && !errorInfo.retryable);
  const meta = STATUS_META[status];

  return (
    <div
      className="fixed inset-0 z-50 bg-[#061326]/45 backdrop-blur-[2px] flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="YatraSaathi Voice AI"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          teardownMediaAndSocket('idle');
          setVoicePanelOpen(false);
        }
      }}
    >
      <div className="w-full max-w-md bg-white h-full shadow-2xl flex flex-col">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-100 flex items-start justify-between gap-3 bg-gradient-to-r from-[#0b1f3a] to-[#16345d] text-white">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="w-8 h-8 rounded-lg bg-white/15 flex items-center justify-center shrink-0">
                <Mic className="w-4 h-4 text-sky-200" />
              </span>
              <div>
                <h2 className="text-base font-semibold leading-tight">YatraSaathi Voice AI</h2>
                <p className="text-xs text-sky-100/80">Your Personal Multilingual Travel Companion</p>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              teardownMediaAndSocket('idle');
              setVoicePanelOpen(false);
            }}
            aria-label="Close YatraSaathi Voice AI"
            className="p-1.5 rounded-lg text-white/75 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4.5 h-4.5" />
          </button>
        </div>

        {/* Status & Language Controls */}
        <div className="px-5 py-3 border-b border-slate-100 bg-slate-50/70 flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2 text-xs font-medium" role="status" aria-live="polite">
            <span className={`w-2 h-2 rounded-full ${meta.dot}`} />
            <span className={meta.text}>{meta.label}</span>
            {activeTool && (
              <span className="text-[11px] text-slate-500 bg-white border border-slate-200 px-2 py-0.5 rounded-md">
                {activeTool.replace(/_/g, ' ')}
              </span>
            )}
          </div>

          <label className="flex items-center gap-1.5 text-xs text-slate-600">
            <Globe className="w-3.5 h-3.5 text-[#1d4ed8]" />
            <span className="sr-only">Preferred language</span>
            <select
              value={selectedLanguage}
              onChange={(e) => handleLanguageChange(e.target.value)}
              aria-label="Preferred language"
              className="text-xs font-medium text-[#0b1f3a] bg-white border border-slate-200 rounded-lg px-2 py-1 focus:border-[#1d4ed8] focus:outline-none cursor-pointer"
            >
              {languages.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.label === lang.nativeLabel ? lang.label : `${lang.label} · ${lang.nativeLabel}`}
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Mode Switch Tabs */}
        <div className="px-5 pt-3 flex items-center gap-1 border-b border-slate-100" role="tablist">
          {[
            { id: 'voice' as const, label: 'Voice', icon: Mic },
            { id: 'text' as const, label: 'Text Chat', icon: MessageSquare },
            { id: 'history' as const, label: 'History', icon: History },
          ].map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={`flex items-center gap-1.5 px-3 py-2 text-xs font-medium border-b-2 transition-colors cursor-pointer ${
                tab === id
                  ? 'border-[#1d4ed8] text-[#1d4ed8]'
                  : 'border-transparent text-slate-500 hover:text-[#0b1f3a]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          ))}
        </div>

        {/* Error / Auth Banner */}
        {!isFirebaseAuthenticated && tab !== 'history' && (
          <div className="mx-5 mt-3 p-3 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-between gap-3">
            <p className="text-xs text-[#0b1f3a] leading-snug">
              Sign in with Google or email to use real-time Voice AI and save transcripts.
            </p>
            <button
              type="button"
              onClick={() => openAuthModal('login')}
              className="px-3 py-1.5 rounded-lg bg-[#1d4ed8] text-white text-xs font-medium whitespace-nowrap hover:bg-[#1e40af] cursor-pointer"
            >
              Sign In
            </button>
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="mx-5 mt-3 p-3 rounded-xl bg-red-50 border border-red-200 flex items-start gap-2 text-xs text-red-800"
          >
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <div className="flex-1 leading-snug">
              <p className="font-medium">{errorMsg}</p>
              {retryCountdownSeconds > 0 && (
                <p className="text-[11px] text-red-700/90 mt-1">
                  {retryAttemptDisplay > 0
                    ? `Retrying automatically in ${formatCountdown(retryCountdownSeconds)} (attempt ${retryAttemptDisplay} of ${MAX_CLIENT_AUTO_RETRIES})...`
                    : `Please wait ${formatCountdown(retryCountdownSeconds)} before retrying.`}
                </p>
              )}
              {errorInfo?.isDailyQuota && (
                <p className="text-[11px] text-red-700/90 mt-1">
                  Automatic retry is paused because the daily usage limit or billing allowance was reached. Your conversation is preserved in Text Chat.
                </p>
              )}
              <div className="flex flex-wrap items-center gap-3 mt-2">
                {tab === 'voice' && retryCountdownSeconds > 0 && retryAttemptDisplay > 0 && (
                  <button
                    type="button"
                    onClick={() => clearRetryTimers()}
                    className="font-medium text-red-700 hover:underline cursor-pointer"
                  >
                    Stop Auto-Retry
                  </button>
                )}
                {tab === 'voice' && !errorInfo?.isDailyQuota && (
                  <button
                    type="button"
                    disabled={isRetryDisabled}
                    onClick={() => void startVoiceConversation()}
                    className="inline-flex items-center gap-1 font-medium text-red-700 hover:underline disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    {retryCountdownSeconds > 0
                      ? `Retry in ${formatCountdown(retryCountdownSeconds)}`
                      : 'Retry Voice'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    clearRetryTimers();
                    setErrorMsg(null);
                    setErrorInfo(null);
                    setTab('text');
                  }}
                  className="font-medium text-[#1d4ed8] hover:underline cursor-pointer"
                >
                  Continue in Text Chat
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Main Scroll Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
          {tab === 'history' ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-slate-600">Saved Voice Sessions</p>
                {historySessions.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleClearHistory()}
                    className="inline-flex items-center gap-1 text-xs font-medium text-red-600 hover:underline cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Clear History
                  </button>
                )}
              </div>

              {!isFirebaseAuthenticated ? (
                <p className="text-xs text-slate-500 py-8 text-center">
                  Sign in to view your saved Voice AI conversation history.
                </p>
              ) : historyLoading ? (
                <div className="py-10 flex items-center justify-center text-slate-400">
                  <Loader2 className="w-5 h-5 animate-spin" />
                </div>
              ) : historySessions.length === 0 ? (
                <p className="text-xs text-slate-500 py-8 text-center">
                  No voice sessions recorded yet. Start a conversation to see transcripts here.
                </p>
              ) : (
                historySessions.map((session) => (
                  <div
                    key={session.id}
                    className="rounded-xl border border-slate-200 p-3.5 space-y-2 bg-white"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-[#0b1f3a]">
                          {new Date(session.startedAt).toLocaleString('en-IN', {
                            day: '2-digit',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Language: {session.language} · {session.durationSeconds}s · {session.status}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleDeleteSession(session.id)}
                        aria-label="Delete voice session"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    {session.transcript.length > 0 ? (
                      <div className="space-y-1.5 pt-1 border-t border-slate-100">
                        {session.transcript.slice(0, 4).map((t, i) => (
                          <p key={i} className="text-xs text-slate-600 leading-snug">
                            <span className="font-semibold text-[#0b1f3a]">
                              {t.role === 'user' ? 'You: ' : 'YatraSaathi: '}
                            </span>
                            {t.text}
                          </p>
                        ))}
                      </div>
                    ) : (
                      <p className="text-[11px] text-slate-400 italic">No transcript text saved.</p>
                    )}
                  </div>
                ))
              )}
            </div>
          ) : (
            <>
              {messages.length === 0 && !liveUserDraft && !liveAssistantDraft && (
                <div className="py-6 text-center space-y-3">
                  <div className="w-14 h-14 mx-auto rounded-2xl bg-[#eff6ff] text-[#1d4ed8] flex items-center justify-center">
                    {tab === 'voice' ? <Volume2 className="w-7 h-7" /> : <MessageSquare className="w-7 h-7" />}
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-[#0b1f3a]">
                      Plan trips naturally in your language
                    </p>
                    <p className="text-xs text-slate-500 max-w-xs mx-auto leading-relaxed">
                      Ask in English, Telugu, Hindi, Tamil, Kannada, Malayalam, Marathi, Bengali, or mix languages naturally (e.g., “Hyderabad nundi Araku Valley trip plan cheyyi”).
                    </p>
                  </div>
                  <div className="flex flex-wrap justify-center gap-1.5 pt-1">
                    {[
                      'Nearest railway station to Munnar',
                      'Hyderabad to Araku Valley route',
                      'Best hill stations in Meghalaya',
                      'Vijayawada నుండి Lambasingi ఎలా వెళ్ళాలి?',
                    ].map((sample) => (
                      <button
                        key={sample}
                        type="button"
                        onClick={() => {
                          setTab('text');
                          setTextInput(sample);
                        }}
                        className="text-[11px] px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-600 hover:border-[#1d4ed8] hover:text-[#1d4ed8] bg-slate-50 cursor-pointer"
                      >
                        {sample}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                      m.role === 'user'
                        ? 'bg-[#1d4ed8] text-white rounded-br-sm'
                        : 'bg-slate-100 text-[#0b1f3a] rounded-bl-sm'
                    }`}
                  >
                    <p className="whitespace-pre-wrap">{m.text}</p>
                    {m.toolsUsed && m.toolsUsed.length > 0 && (
                      <p className="text-[10px] opacity-75 mt-1.5">
                        Tools: {m.toolsUsed.map((t) => t.name.replace(/_/g, ' ')).join(', ')}
                      </p>
                    )}
                  </div>
                  <span className="text-[10px] text-slate-400 mt-1 px-1">
                    {m.role === 'user' ? 'You' : 'YatraSaathi AI'} · {m.timestamp}
                  </span>
                </div>
              ))}

              {liveUserDraft && (
                <div className="flex flex-col items-end">
                  <div className="max-w-[85%] rounded-2xl rounded-br-sm px-3.5 py-2.5 text-xs bg-[#1d4ed8]/80 text-white">
                    {liveUserDraft}
                  </div>
                  <span className="text-[10px] text-slate-400 mt-1 px-1">Listening...</span>
                </div>
              )}

              {liveAssistantDraft && (
                <div className="flex flex-col items-start">
                  <div className="max-w-[85%] rounded-2xl rounded-bl-sm px-3.5 py-2.5 text-xs bg-sky-50 border border-sky-200 text-[#0b1f3a]">
                    {liveAssistantDraft}
                  </div>
                  <span className="text-[10px] text-sky-600 mt-1 px-1">Speaking...</span>
                </div>
              )}

              {textLoading && (
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#1d4ed8]" />
                  Thinking with YatraSaathi tools...
                </div>
              )}

              <div ref={scrollEndRef} />
            </>
          )}
        </div>

        {/* Bottom Controls */}
        <div className="px-5 py-4 border-t border-slate-100 bg-white space-y-3">
          {tab === 'voice' && (
            <div className="flex items-center justify-center gap-2.5">
              {!isActive ? (
                <button
                  type="button"
                  disabled={retryCountdownSeconds > 0 || startLockRef.current}
                  onClick={() => void startVoiceConversation()}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#1d4ed8] hover:bg-[#1e40af] disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold shadow-sm transition-colors cursor-pointer"
                >
                  <Mic className="w-4.5 h-4.5" />
                  {retryCountdownSeconds > 0
                    ? `Please wait (${formatCountdown(retryCountdownSeconds)})`
                    : 'Start Voice Conversation'}
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      speechGateRef.current.reset();
                      setMuted((m) => !m);
                    }}
                    aria-label={muted ? 'Unmute microphone' : 'Mute microphone'}
                    className={`p-3 rounded-xl border text-xs font-medium transition-colors cursor-pointer ${
                      muted
                        ? 'bg-amber-50 border-amber-300 text-amber-800'
                        : 'bg-white border-slate-200 text-[#0b1f3a] hover:bg-slate-50'
                    }`}
                  >
                    {muted ? <MicOff className="w-4.5 h-4.5" /> : <Mic className="w-4.5 h-4.5" />}
                  </button>

                  {status === 'speaking' && (
                    <button
                      type="button"
                      onClick={handleInterrupt}
                      aria-label="Interrupt assistant speech"
                      className="inline-flex items-center gap-1.5 px-3.5 py-3 rounded-xl border border-slate-200 text-xs font-medium text-[#0b1f3a] hover:bg-slate-50 cursor-pointer"
                    >
                      <Square className="w-3.5 h-3.5 fill-current" />
                      Interrupt
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => teardownMediaAndSocket('disconnected')}
                    className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-semibold transition-colors cursor-pointer"
                  >
                    <PhoneOff className="w-4.5 h-4.5" />
                    End Conversation
                  </button>
                </>
              )}
            </div>
          )}

          {tab === 'text' && (
            <form onSubmit={(e) => void handleSendText(e)} className="flex items-center gap-2">
              <input
                type="text"
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                placeholder="Ask in English, Telugu, Hindi, Tamil..."
                aria-label="Message YatraSaathi AI"
                className="flex-1 px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 focus:border-[#1d4ed8] focus:outline-none"
              />
              <button
                type="submit"
                disabled={textLoading || !textInput.trim()}
                aria-label="Send message"
                className="p-2.5 rounded-xl bg-[#1d4ed8] hover:bg-[#1e40af] disabled:opacity-50 text-white cursor-pointer"
              >
                <Send className="w-4.5 h-4.5" />
              </button>
            </form>
          )}

          <p className="flex items-start gap-1.5 text-[10px] text-slate-400 leading-snug">
            <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-slate-400 mt-0.5" />
            <span>{privacyNotice}</span>
          </p>
        </div>
      </div>
    </div>
  );
}
