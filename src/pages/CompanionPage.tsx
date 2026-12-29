import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Camera,
  Languages,
  Bell,
  CheckSquare,
  Compass,
  ShieldAlert,
  Wallet,
  Globe2,
  BookOpen,
  Sparkles,
  Mic,
  Volume2,
  Copy,
  Wifi,
  WifiOff,
  Trash2,
  Clock,
  CheckCircle2,
  Plus,
  AlertTriangle,
  Upload,
  BellOff,
  RotateCcw,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiClient } from '../services/apiClient';
import { Button } from '../components/ui/Button';
import { LiveCompanionDashboard } from '../components/companion/LiveCompanionDashboard';
import {
  formatDueDeltaLabel,
  urgencyBadgeClasses,
} from '../components/companion/reminderTime';

type CompanionTab = 'overview' | 'camera' | 'translator' | 'reminders' | 'checklists';
type CameraMode = 'landmark' | 'sign' | 'menu' | 'object';
type TripStyle = 'general' | 'family' | 'business' | 'pilgrimage' | 'road-trip';

const PHRASEBOOK_CACHE_KEY = 'tripmate_offline_phrasebook_v1';

interface CachedPhrasebook {
  phrases: Array<{ id: string; category: string; en: string; translations: Record<string, string> }>;
  languages: Array<{ code: string; label: string; nativeLabel: string; bcp47: string }>;
  cachedAt: string;
}

const DEFAULT_REMINDER_CATEGORIES = [
  { id: 'departure', label: 'Departure' },
  { id: 'check-in', label: 'Check-in' },
  { id: 'hotel', label: 'Hotel' },
  { id: 'document', label: 'Document / Visa' },
  { id: 'packing', label: 'Packing' },
  { id: 'budget', label: 'Budget' },
  { id: 'safety', label: 'Safety Check-in' },
];

const CAMERA_MODES: Array<{ id: CameraMode; label: string; desc: string }> = [
  { id: 'landmark', label: 'Landmark', desc: 'Monuments, temples, architecture & heritage sites' },
  { id: 'sign', label: 'Signboard', desc: 'Street signs, station boards & transit notices' },
  { id: 'menu', label: 'Menu', desc: 'Dishes, translations & cautious allergen notes' },
  { id: 'object', label: 'Travel Object', desc: 'Everyday items, tickets, labels & souvenirs' },
];

const TRIP_STYLES: Array<{ id: TripStyle; label: string }> = [
  { id: 'general', label: 'General' },
  { id: 'family', label: 'Family' },
  { id: 'business', label: 'Business' },
  { id: 'pilgrimage', label: 'Pilgrimage' },
  { id: 'road-trip', label: 'Road Trip' },
];

function getDefaultDueAtLocal(): string {
  const d = new Date(Date.now() + 24 * 60 * 60 * 1000);
  d.setMinutes(0, 0, 0);
  const offset = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - offset).toISOString().slice(0, 16);
}

export default function CompanionPage() {
  const { isFirebaseAuthenticated, showToast } = useApp();
  const [tab, setTab] = useState<CompanionTab>('overview');
  const [isOnline, setIsOnline] = useState<boolean>(typeof navigator !== 'undefined' ? navigator.onLine : true);

  // Overview & real-time SSE state
  const [summary, setSummary] = useState<Awaited<ReturnType<typeof apiClient.getCompanionSummary>> | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [streamStatus, setStreamStatus] = useState<'connected' | 'reconnecting' | 'disconnected'>('disconnected');
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const serverOffsetMsRef = useRef<number>(0);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [reminderFilter, setReminderFilter] = useState<'all' | 'due' | 'upcoming' | 'snoozed' | 'completed'>('all');
  const notifiedIdsRef = useRef<Set<string>>(new Set());
  const [notifPermission, setNotifPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'
  );

  // Translator + offline phrasebook state
  const [languages, setLanguages] = useState<Array<{ code: string; label: string; nativeLabel: string; bcp47: string }>>([]);
  const [phrasebook, setPhrasebook] = useState<CachedPhrasebook | null>(null);
  const [phrasebookSource, setPhrasebookSource] = useState<'live' | 'offline-cache' | 'none'>('none');
  const [phraseCategory, setPhraseCategory] = useState<string>('all');
  const [sourceText, setSourceText] = useState('');
  const [targetLang, setTargetLang] = useState('hi');
  const [translating, setTranslating] = useState(false);
  const [translationResult, setTranslationResult] = useState<Awaited<ReturnType<typeof apiClient.translateCompanionText>> | null>(null);
  const [translationHistory, setTranslationHistory] = useState<
    Array<{ id: string; sourceText: string; translatedText: string; sourceLang: string; targetLang: string; createdAt: string }>
  >([]);
  const [listening, setListening] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);

  // Camera state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [cameraMode, setCameraMode] = useState<CameraMode>('landmark');
  const [cameraTargetLang, setCameraTargetLang] = useState('en');
  const [cameraHint, setCameraHint] = useState('');
  const [cameraConsent, setCameraConsent] = useState(false);
  const [selectedFileMeta, setSelectedFileMeta] = useState<{ name: string; mimeType: string; base64Data: string; previewUrl: string } | null>(null);
  const [cameraBusy, setCameraBusy] = useState(false);
  const [cameraResult, setCameraResult] = useState<Awaited<ReturnType<typeof apiClient.analyzeCompanionCamera>> | null>(null);

  // Reminders state
  const detectedTz = useMemo(() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    } catch {
      return 'UTC';
    }
  }, []);
  const [reminders, setReminders] = useState<
    Array<{ id: string; title: string; category: string; dueAt: string; timezone: string; notes: string; status: 'pending' | 'snoozed' | 'completed' }>
  >([]);
  const [rTitle, setRTitle] = useState('');
  const [rCategory, setRCategory] = useState('departure');
  const [rDueAt, setRDueAt] = useState(getDefaultDueAtLocal);
  const [rTimezone, setRTimezone] = useState(detectedTz);
  const [rNotes, setRNotes] = useState('');
  const [rBusy, setRBusy] = useState(false);

  // Checklists state
  const [cTitle, setCTitle] = useState('Tokyo Family Trip');
  const [cDest, setCDest] = useState('Tokyo');
  const [cStyle, setCStyle] = useState<TripStyle>('family');
  const [cIntl, setCIntl] = useState(true);
  const [cWet, setCWet] = useState(true);
  const [cCold, setCCold] = useState(false);
  const [cBusy, setCBusy] = useState(false);
  const [activeChecklist, setActiveChecklist] = useState<{
    id: string | null;
    title: string;
    items: Array<{ id: string; label: string; category: string; checked: boolean }>;
  } | null>(null);
  const [savedChecklists, setSavedChecklists] = useState<
    Array<{
      id: string;
      title: string;
      destination: string;
      tripStyle: string;
      isInternational: boolean;
      itemsJson: Array<{ id: string; label: string; category: string; checked: boolean }>;
    }>
  >([]);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Load languages + offline phrasebook (with localStorage fallback)
  useEffect(() => {
    let active = true;
    const loadCached = () => {
      try {
        const raw = localStorage.getItem(PHRASEBOOK_CACHE_KEY);
        if (!raw) return false;
        const parsed = JSON.parse(raw) as CachedPhrasebook;
        if (Array.isArray(parsed.phrases) && Array.isArray(parsed.languages) && active) {
          setPhrasebook(parsed);
          setLanguages(parsed.languages);
          setPhrasebookSource('offline-cache');
          return true;
        }
      } catch {
        // ignore invalid localStorage entry
      }
      return false;
    };

    const fetchLanguagesAndPhrasebook = async () => {
      try {
        const [langRes, pbRes] = await Promise.all([
          apiClient.getCompanionLanguages(),
          apiClient.getOfflinePhrasebook(),
        ]);
        if (!active) return;
        setLanguages(langRes.languages);
        setVoiceNotice(langRes.voiceNote);
        const cached: CachedPhrasebook = {
          phrases: pbRes.phrases,
          languages: pbRes.languages,
          cachedAt: new Date().toISOString(),
        };
        setPhrasebook(cached);
        setPhrasebookSource('live');
        try {
          localStorage.setItem(PHRASEBOOK_CACHE_KEY, JSON.stringify(cached));
        } catch {
          // ignore storage quota errors
        }
      } catch {
        if (!loadCached() && active) {
          setPhrasebookSource('none');
        }
      }
    };

    void fetchLanguagesAndPhrasebook();
    return () => {
      active = false;
    };
  }, []);

  const applyServerTime = useCallback((iso?: string) => {
    if (!iso) return;
    const parsed = Date.parse(iso);
    if (Number.isFinite(parsed)) {
      serverOffsetMsRef.current = parsed - Date.now();
      setLastSyncedAt(iso);
    }
  }, []);

  const loadSummary = useCallback(async () => {
    if (!isFirebaseAuthenticated) {
      setSummary(null);
      return;
    }
    setSummaryLoading(true);
    try {
      const res = await apiClient.getCompanionSummary();
      setSummary(res);
      applyServerTime(res.serverTime);
    } catch {
      setSummary(null);
    } finally {
      setSummaryLoading(false);
    }
  }, [isFirebaseAuthenticated, applyServerTime]);

  const loadTranslationHistory = useCallback(async () => {
    if (!isFirebaseAuthenticated) return;
    try {
      const res = await apiClient.listCompanionTranslations();
      setTranslationHistory(res.translations);
    } catch {
      // ignore if offline or unauthenticated
    }
  }, [isFirebaseAuthenticated]);

  const loadReminders = useCallback(async () => {
    if (!isFirebaseAuthenticated) return;
    try {
      const res = await apiClient.listCompanionReminders();
      setReminders(res.reminders);
      applyServerTime(res.serverTime);
    } catch {
      // ignore
    }
  }, [isFirebaseAuthenticated, applyServerTime]);

  const loadChecklists = useCallback(async () => {
    if (!isFirebaseAuthenticated) return;
    try {
      const res = await apiClient.listCompanionChecklists();
      setSavedChecklists(res.checklists);
    } catch {
      // ignore
    }
  }, [isFirebaseAuthenticated]);

  // 1-second live clock anchored to serverTime offset for skew-free countdowns
  useEffect(() => {
    const id = window.setInterval(() => {
      setNowMs(Date.now() + serverOffsetMsRef.current);
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  // Opt-in browser Notification API trigger when an active reminder crosses dueAt
  useEffect(() => {
    if (notifPermission !== 'granted' || typeof window === 'undefined' || !('Notification' in window)) return;
    for (const rem of reminders) {
      if (rem.status === 'completed') continue;
      const dueMs = Date.parse(rem.dueAt);
      if (!Number.isFinite(dueMs)) continue;
      const key = `${rem.id}:${rem.dueAt}`;
      if (dueMs <= nowMs && !notifiedIdsRef.current.has(key)) {
        notifiedIdsRef.current.add(key);
        try {
          new Notification(`YatraSaathi Reminder: ${rem.title}`, {
            body: rem.notes || `${rem.category} alert (${rem.timezone})`,
          });
        } catch {
          // ignore notification failure in restricted iframes
        }
      }
    }
  }, [nowMs, reminders, notifPermission]);

  const handleRequestNotifPermission = useCallback(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      showToast('Browser notifications are not supported on this device.', 'info');
      return;
    }
    if (Notification.permission === 'granted') {
      showToast('Browser alerts are already enabled.', 'success');
      return;
    }
    void Notification.requestPermission().then((perm) => {
      setNotifPermission(perm);
      if (perm === 'granted') showToast('Browser alerts enabled for due reminders.', 'success');
      else showToast('Browser alerts blocked by browser settings.', 'info');
    });
  }, [showToast]);

  // Initial load + authenticated real-time SSE stream with auto-reconnect
  useEffect(() => {
    void loadSummary();
    if (!isFirebaseAuthenticated) {
      setStreamStatus('disconnected');
      return;
    }
    void loadTranslationHistory();
    void loadReminders();
    void loadChecklists();

    const controller = new AbortController();
    let reconnectTimer: number | null = null;
    let active = true;

    const connect = async () => {
      if (!active || controller.signal.aborted) return;
      try {
        await apiClient.connectCompanionStream({
          signal: controller.signal,
          onStatusChange: (status) => {
            if (active) setStreamStatus(status);
          },
          onSnapshot: (snapshot) => {
            if (!active) return;
            setSummary(snapshot);
            applyServerTime(snapshot.serverTime);
            void loadReminders();
          },
          onHeartbeat: (serverTime) => {
            if (active) applyServerTime(serverTime);
          },
        });
      } catch {
        if (!active || controller.signal.aborted) return;
        setStreamStatus('reconnecting');
      }
      if (active && !controller.signal.aborted) {
        reconnectTimer = window.setTimeout(() => {
          void connect();
        }, 6000);
      }
    };

    void connect();

    return () => {
      active = false;
      controller.abort();
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
    };
  }, [isFirebaseAuthenticated, applyServerTime, loadSummary, loadTranslationHistory, loadReminders, loadChecklists]);

  const handleTranslate = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleaned = sourceText.trim();
    if (!cleaned) {
      showToast('Enter text to translate.', 'info');
      return;
    }
    setTranslating(true);
    try {
      const res = await apiClient.translateCompanionText({
        text: cleaned,
        sourceLang: 'auto',
        targetLang,
        modality: 'text',
        saveHistory: isFirebaseAuthenticated,
      });
      setTranslationResult(res);
      if (isFirebaseAuthenticated) void loadTranslationHistory();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Translation failed.', 'error');
    } finally {
      setTranslating(false);
    }
  };

  const handleVoiceInput = () => {
    type SpeechRecognitionCtor = new () => {
      lang: string;
      interimResults: boolean;
      onresult: (event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
      onerror: () => void;
      onend: () => void;
      start: () => void;
    };
    const w = window as unknown as { SpeechRecognition?: SpeechRecognitionCtor; webkitSpeechRecognition?: SpeechRecognitionCtor };
    const SR = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!SR) {
      showToast('Voice dictation is unavailable in this browser. Please type your phrase.', 'info');
      return;
    }
    try {
      const rec = new SR();
      rec.lang = 'en-US';
      rec.interimResults = false;
      setListening(true);
      rec.onresult = (event) => {
        const transcript = event.results[0]?.[0]?.transcript ?? '';
        if (transcript) setSourceText(transcript);
      };
      rec.onerror = () => {
        setListening(false);
        showToast('Could not capture speech. Check microphone permission.', 'error');
      };
      rec.onend = () => setListening(false);
      rec.start();
    } catch {
      setListening(false);
      showToast('Voice input could not start.', 'error');
    }
  };

  const speakText = (text: string, langCode: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      showToast('Audio playback is not supported in this browser.', 'info');
      return;
    }
    const langMeta = languages.find((l) => l.code === langCode);
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = langMeta?.bcp47 ?? langCode;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
  };

  const copyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast('Copied to clipboard.', 'success');
    } catch {
      showToast('Unable to copy text in this browser.', 'info');
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('Please select a JPEG, PNG, or WebP image.', 'error');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      showToast('Image must be 5 MB or smaller.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = dataUrl.indexOf(',');
      if (commaIdx === -1) return;
      const base64Data = dataUrl.slice(commaIdx + 1);
      setSelectedFileMeta({
        name: file.name,
        mimeType: file.type,
        base64Data,
        previewUrl: dataUrl,
      });
      setCameraResult(null);
    };
    reader.readAsDataURL(file);
  };

  const handleCameraAnalyze = async () => {
    if (!isFirebaseAuthenticated) {
      showToast('Please sign in to analyze photos with AI Camera.', 'info');
      return;
    }
    if (!selectedFileMeta) {
      showToast('Upload or capture a photo first.', 'info');
      return;
    }
    if (!cameraConsent) {
      showToast('Confirm consent before sending the photo for analysis.', 'info');
      return;
    }
    setCameraBusy(true);
    try {
      const res = await apiClient.analyzeCompanionCamera({
        mode: cameraMode,
        mimeType: selectedFileMeta.mimeType,
        base64Data: selectedFileMeta.base64Data,
        targetLang: cameraTargetLang,
        optionalHint: cameraHint.trim() || undefined,
        userConsentToProcess: true,
      });
      setCameraResult(res);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'AI Camera analysis failed.', 'error');
    } finally {
      setCameraBusy(false);
    }
  };

  const handleCreateReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isFirebaseAuthenticated) {
      showToast('Sign in to save personal travel reminders.', 'info');
      return;
    }
    if (!rTitle.trim() || !rDueAt) return;
    setRBusy(true);
    try {
      const dueIso = new Date(rDueAt).toISOString();
      await apiClient.createCompanionReminder({
        title: rTitle.trim(),
        category: rCategory,
        dueAt: dueIso,
        timezone: rTimezone.trim() || detectedTz,
        notes: rNotes.trim() || undefined,
      });
      setRTitle('');
      setRNotes('');
      showToast('Reminder saved.', 'success');
      await Promise.all([loadReminders(), loadSummary()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not save reminder.', 'error');
    } finally {
      setRBusy(false);
    }
  };

  const handleReminderStatus = async (
    id: string,
    status: 'pending' | 'snoozed' | 'completed',
    snoozeMs = 2 * 60 * 60 * 1000
  ) => {
    try {
      const extra =
        status === 'snoozed'
          ? { dueAt: new Date(Date.now() + snoozeMs).toISOString() }
          : {};
      await apiClient.updateCompanionReminder(id, { status, ...extra });
      await Promise.all([loadReminders(), loadSummary()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update reminder.', 'error');
    }
  };

  const applyQuickReminderPreset = (title: string, category: string, offsetMs: number) => {
    const target = new Date(Date.now() + offsetMs);
    const offset = target.getTimezoneOffset() * 60000;
    setRTitle(title);
    setRCategory(category);
    setRDueAt(new Date(target.getTime() - offset).toISOString().slice(0, 16));
  };

  const handleDeleteReminder = async (id: string) => {
    try {
      await apiClient.deleteCompanionReminder(id);
      await Promise.all([loadReminders(), loadSummary()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not delete reminder.', 'error');
    }
  };

  const handleGenerateChecklist = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!cTitle.trim() || !cDest.trim()) return;
    setCBusy(true);
    try {
      const res = await apiClient.generateCompanionChecklist({
        title: cTitle.trim(),
        destination: cDest.trim(),
        tripStyle: cStyle,
        isInternational: cIntl,
        wetWeather: cWet,
        coldWeather: cCold,
        save: isFirebaseAuthenticated,
      });
      setActiveChecklist({
        id: res.checklist?.id ?? null,
        title: `${cTitle.trim()} — ${cDest.trim()}`,
        items: (res.items ?? []).map((item) => ({ ...item, checked: Boolean(item.checked) })),
      });
      if (isFirebaseAuthenticated) {
        await Promise.all([loadChecklists(), loadSummary()]);
      }
      showToast('Adaptive checklist ready.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to generate checklist.', 'error');
    } finally {
      setCBusy(false);
    }
  };

  const toggleChecklistItem = async (itemId: string) => {
    if (!activeChecklist) return;
    const nextItems = activeChecklist.items.map((item) =>
      item.id === itemId ? { ...item, checked: !item.checked } : item
    );
    setActiveChecklist({ ...activeChecklist, items: nextItems });
    if (activeChecklist.id && isFirebaseAuthenticated) {
      try {
        await apiClient.updateCompanionChecklist(activeChecklist.id, nextItems);
        void loadChecklists();
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Could not persist checklist change.', 'error');
      }
    }
  };

  const phraseCategories = useMemo(() => {
    const set = new Set<string>();
    phrasebook?.phrases.forEach((p) => set.add(p.category));
    return ['all', ...Array.from(set)];
  }, [phrasebook]);

  const filteredPhrases = useMemo(() => {
    if (!phrasebook) return [];
    if (phraseCategory === 'all') return phrasebook.phrases;
    return phrasebook.phrases.filter((p) => p.category === phraseCategory);
  }, [phrasebook, phraseCategory]);

  const tabs: Array<{ id: CompanionTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'overview', label: 'Overview', icon: Compass },
    { id: 'camera', label: 'AI Camera', icon: Camera },
    { id: 'translator', label: 'Translator', icon: Languages },
    { id: 'reminders', label: 'Reminders', icon: Bell },
    { id: 'checklists', label: 'Checklists', icon: CheckSquare },
  ];

  return (
    <div className="bg-[#f7f9fc] min-h-screen pb-20">
      <div className="bg-[#0b1f3a] text-white py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs text-sky-200 font-medium flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" /> Phase 4 Smart Travel Companion
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight mt-0.5">
              Smart Travel Companion
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 mt-1">
              AI camera vision, multilingual translation, offline phrasebook, timezone reminders, and adaptive checklists.
            </p>
          </div>
          <div className="flex items-center gap-2 self-start sm:self-auto">
            <span
              className={`inline-flex items-center gap-1.5 text-xs font-medium rounded-lg px-3 py-1.5 border ${
                isOnline
                  ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-100'
                  : 'border-amber-400/40 bg-amber-500/20 text-amber-100'
              }`}
            >
              {isOnline ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
              {isOnline ? 'Online' : 'Offline Mode'}
            </span>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-1.5 flex gap-1 overflow-x-auto no-scrollbar">
          {tabs.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium whitespace-nowrap cursor-pointer transition-colors ${
                tab === id
                  ? 'bg-[#0b1f3a] text-white'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-[#0b1f3a]'
              }`}
            >
              <Icon className="w-4 h-4" />
              {label}
            </button>
          ))}
        </div>

        {/* OVERVIEW TAB */}
        {tab === 'overview' && (
          <div className="space-y-6">
            <LiveCompanionDashboard
              isAuthenticated={isFirebaseAuthenticated}
              summary={summary}
              summaryLoading={summaryLoading}
              streamStatus={streamStatus}
              lastSyncedAt={lastSyncedAt}
              nowMs={nowMs}
              notifPermission={notifPermission}
              onRequestNotifPermission={handleRequestNotifPermission}
              onRefresh={() => {
                void loadSummary();
                if (isFirebaseAuthenticated) void loadReminders();
              }}
              onJumpTab={(next) => setTab(next)}
              onReminderAction={(id, action) => {
                if (action === 'snooze-15m') void handleReminderStatus(id, 'snoozed', 15 * 60 * 1000);
                else if (action === 'snooze-2h') void handleReminderStatus(id, 'snoozed', 2 * 60 * 60 * 1000);
                else void handleReminderStatus(id, 'completed');
              }}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {[
                {
                  title: 'AI Travel Workspace',
                  desc: 'Chat with Gemini, RAG & MCP tools for live itineraries, weather, and budgets.',
                  to: '/ai',
                  icon: Sparkles,
                },
                {
                  title: '3D Globe & Offline Maps',
                  desc: 'Explore 28 Indian States + 8 UTs, 249 countries, road routes & offline metadata packs.',
                  to: '/globe',
                  icon: Globe2,
                },
                {
                  title: 'Digital Travel Wallet',
                  desc: 'Manage travel documents with short-lived signed download links.',
                  to: '/dashboard',
                  icon: Wallet,
                },
                {
                  title: 'Safety & SOS Center',
                  desc: 'Verified country emergency numbers, trusted contacts & consent-based location sharing.',
                  to: '/safety',
                  icon: ShieldAlert,
                },
                {
                  title: 'Passport & Travel Journal',
                  desc: 'Review verified trip stamps and private or public travel memories.',
                  to: '/passport',
                  icon: BookOpen,
                },
              ].map((card) => {
                const Icon = card.icon;
                return (
                  <Link
                    key={card.to}
                    to={card.to}
                    className="bg-white rounded-2xl border border-slate-200 p-5 hover:border-[#1d4ed8] transition-colors group space-y-2"
                  >
                    <div className="w-9 h-9 rounded-xl bg-blue-50 text-[#1d4ed8] flex items-center justify-center">
                      <Icon className="w-4 h-4" />
                    </div>
                    <h3 className="text-sm font-bold text-[#0b1f3a] group-hover:text-[#1d4ed8]">
                      {card.title}
                    </h3>
                    <p className="text-xs text-slate-600 leading-relaxed">{card.desc}</p>
                  </Link>
                );
              })}
            </div>
          </div>
        )}

        {/* AI CAMERA TAB */}
        {tab === 'camera' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
              <div>
                <h2 className="text-lg font-bold text-[#0b1f3a] flex items-center gap-2">
                  <Camera className="w-5 h-5 text-[#1d4ed8]" /> Consent-Gated AI Camera
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  Photos are validated server-side and analyzed via Gemini Vision only after you check consent. Raw images are never persisted to the database.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {CAMERA_MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setCameraMode(m.id)}
                    className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                      cameraMode === m.id
                        ? 'border-[#1d4ed8] bg-blue-50 text-[#0b1f3a]'
                        : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <p className="text-sm font-semibold">{m.label}</p>
                    <p className="text-[11px] text-slate-500 mt-0.5">{m.desc}</p>
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">Output Language</span>
                  <select
                    value={cameraTargetLang}
                    onChange={(e) => setCameraTargetLang(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                  >
                    {(languages.length > 0 ? languages : [{ code: 'en', label: 'English', nativeLabel: 'English', bcp47: 'en-US' }]).map((l) => (
                      <option key={l.code} value={l.code}>
                        {l.label} ({l.nativeLabel})
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">Optional Hint</span>
                  <input
                    type="text"
                    value={cameraHint}
                    onChange={(e) => setCameraHint(e.target.value)}
                    maxLength={120}
                    placeholder="e.g. Kyoto train station"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </label>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full rounded-xl border-2 border-dashed border-slate-300 hover:border-[#1d4ed8] bg-slate-50 px-4 py-6 text-center cursor-pointer transition-colors"
              >
                <Upload className="w-5 h-5 text-[#1d4ed8] mx-auto mb-1.5" />
                <p className="text-sm font-medium text-[#0b1f3a]">
                  {selectedFileMeta ? selectedFileMeta.name : 'Take photo or upload image'}
                </p>
                <p className="text-xs text-slate-500 mt-0.5">JPEG, PNG, or WebP · Max 5 MB</p>
              </button>

              {selectedFileMeta && (
                <img
                  src={selectedFileMeta.previewUrl}
                  alt="Selected travel photo preview"
                  className="w-full max-h-56 object-contain rounded-xl border border-slate-200 bg-slate-100"
                />
              )}

              <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={cameraConsent}
                  onChange={(e) => setCameraConsent(e.target.checked)}
                  className="mt-0.5 accent-[#1d4ed8]"
                />
                <span>
                  I consent to sending this photo to Gemini AI solely for this one-time visual analysis.
                </span>
              </label>

              {!isFirebaseAuthenticated && (
                <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                  Sign in required before running server-side AI Camera analysis.
                </p>
              )}

              <Button
                fullWidth
                disabled={cameraBusy || !selectedFileMeta || !cameraConsent || !isFirebaseAuthenticated}
                onClick={() => void handleCameraAnalyze()}
              >
                {cameraBusy ? 'Analyzing Photo...' : `Analyze ${CAMERA_MODES.find((m) => m.id === cameraMode)?.label ?? 'Image'}`}
              </Button>
            </div>

            <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
              <h3 className="text-base font-bold text-[#0b1f3a]">Visual Analysis Result</h3>
              {cameraMode === 'menu' && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 flex items-start gap-2 text-xs text-amber-900">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    AI menu analysis cannot guarantee allergen safety or cross-contamination status. Always confirm directly with restaurant staff.
                  </span>
                </div>
              )}
              {!cameraResult ? (
                <p className="text-sm text-slate-500">
                  Upload or capture a landmark, signboard, menu, or travel object on the left to view structured AI insights here.
                </p>
              ) : (
                <div className="space-y-3 text-sm">
                  <div className="flex items-start justify-between gap-2">
                    <h4 className="text-base font-bold text-[#0b1f3a]">
                      {cameraResult.result.title ?? 'Analysis Complete'}
                    </h4>
                    {cameraResult.result.confidence && (
                      <span className="text-[11px] font-semibold text-[#1d4ed8] bg-blue-50 border border-blue-200 rounded-lg px-2 py-0.5">
                        Confidence: {cameraResult.result.confidence}
                      </span>
                    )}
                  </div>
                  {cameraResult.result.summary && (
                    <p className="text-slate-700 leading-relaxed">{cameraResult.result.summary}</p>
                  )}
                  {cameraResult.result.originalText && (
                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                      <p className="text-[11px] font-semibold text-slate-500 uppercase">
                        Detected Text {cameraResult.result.detectedLanguage ? `(${cameraResult.result.detectedLanguage})` : ''}
                      </p>
                      <p className="text-slate-800 mt-1 whitespace-pre-wrap">{cameraResult.result.originalText}</p>
                    </div>
                  )}
                  {cameraResult.result.translatedText && (
                    <div className="rounded-xl bg-blue-50 border border-blue-200 p-3">
                      <p className="text-[11px] font-semibold text-[#1d4ed8] uppercase">Translation</p>
                      <p className="text-[#0b1f3a] mt-1 whitespace-pre-wrap">{cameraResult.result.translatedText}</p>
                    </div>
                  )}
                  {cameraResult.result.highlights && cameraResult.result.highlights.length > 0 && (
                    <ul className="list-disc list-inside text-xs text-slate-700 space-y-1">
                      {cameraResult.result.highlights.map((h, i) => (
                        <li key={i}>{h}</li>
                      ))}
                    </ul>
                  )}
                  {cameraResult.result.safetyDisclaimer && (
                    <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-3">
                      {cameraResult.result.safetyDisclaimer}
                    </p>
                  )}
                  <p className="text-[11px] text-slate-400">
                    Model: {cameraResult.model} · Mode: {cameraResult.mode}
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TRANSLATOR + OFFLINE PHRASEBOOK TAB */}
        {tab === 'translator' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <form onSubmit={(e) => void handleTranslate(e)} className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <h2 className="text-lg font-bold text-[#0b1f3a] flex items-center gap-2">
                    <Languages className="w-5 h-5 text-[#1d4ed8]" /> Multilingual Travel Translator
                  </h2>
                  <span className="text-xs text-slate-500">{languages.length || 17} languages supported</span>
                </div>

                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">Target Language</span>
                  <select
                    value={targetLang}
                    onChange={(e) => setTargetLang(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                  >
                    {(languages.length > 0 ? languages : [{ code: 'hi', label: 'Hindi', nativeLabel: 'हिन्दी', bcp47: 'hi-IN' }]).map((l) => (
                      <option key={l.code} value={l.code}>
                        {l.label} — {l.nativeLabel}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">Phrase to Translate</span>
                  <textarea
                    rows={3}
                    value={sourceText}
                    onChange={(e) => setSourceText(e.target.value)}
                    maxLength={1200}
                    placeholder="Where is the nearest metro station?"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </label>

                <div className="flex flex-wrap gap-2">
                  <Button type="submit" disabled={translating || !sourceText.trim()}>
                    {translating ? 'Translating...' : 'Translate'}
                  </Button>
                  <Button type="button" variant="outline" onClick={handleVoiceInput}>
                    <Mic className={`w-4 h-4 mr-1.5 ${listening ? 'text-rose-600' : ''}`} />
                    {listening ? 'Listening...' : 'Voice Input'}
                  </Button>
                </div>

                {voiceNotice && <p className="text-[11px] text-slate-500">{voiceNotice}</p>}

                {translationResult && (
                  <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-[11px] font-semibold text-[#1d4ed8] uppercase">
                          Translation ({translationResult.provider})
                        </p>
                        <p className="text-lg font-bold text-[#0b1f3a] mt-0.5">
                          {translationResult.translatedText}
                        </p>
                        {translationResult.pronunciation && (
                          <p className="text-xs text-slate-600 italic mt-0.5">
                            Pronunciation: {translationResult.pronunciation}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => speakText(translationResult.translatedText, targetLang)}
                          className="p-2 rounded-lg border border-blue-200 bg-white text-[#1d4ed8] hover:bg-blue-100 cursor-pointer"
                          title="Listen"
                        >
                          <Volume2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void copyText(translationResult.translatedText)}
                          className="p-2 rounded-lg border border-blue-200 bg-white text-[#1d4ed8] hover:bg-blue-100 cursor-pointer"
                          title="Copy"
                        >
                          <Copy className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                    {translationResult.note && (
                      <p className="text-[11px] text-slate-600">{translationResult.note}</p>
                    )}
                  </div>
                )}
              </form>

              <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
                <h3 className="text-base font-bold text-[#0b1f3a]">Recent Saved Translations</h3>
                {!isFirebaseAuthenticated ? (
                  <p className="text-xs text-slate-500">
                    Sign in to automatically persist and revisit your translation history across devices.
                  </p>
                ) : translationHistory.length === 0 ? (
                  <p className="text-xs text-slate-500">No saved translations yet.</p>
                ) : (
                  <div className="space-y-2 max-h-80 overflow-y-auto">
                    {translationHistory.map((item) => (
                      <div key={item.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs space-y-1">
                        <p className="text-slate-600">{item.sourceText}</p>
                        <p className="font-semibold text-[#0b1f3a]">{item.translatedText}</p>
                        <p className="text-[10px] text-slate-400">
                          {item.sourceLang} → {item.targetLang}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Offline Phrasebook */}
            <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-[#0b1f3a]">Offline Essential Phrasebook</h3>
                  <p className="text-xs text-slate-500">
                    Cached locally in your browser so essential phrases remain available without internet access.
                  </p>
                </div>
                <span className="text-[11px] font-medium px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 text-slate-600 self-start sm:self-auto">
                  Source: {phrasebookSource === 'live' ? 'Synced & Cached Locally' : phrasebookSource === 'offline-cache' ? 'Loaded from Local Cache' : 'Unavailable'}
                </span>
              </div>

              <div className="flex gap-1.5 flex-wrap">
                {phraseCategories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setPhraseCategory(cat)}
                    className={`px-3 py-1 rounded-lg text-xs font-medium capitalize cursor-pointer border ${
                      phraseCategory === cat
                        ? 'bg-[#0b1f3a] text-white border-[#0b1f3a]'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {filteredPhrases.map((p) => {
                  const localTranslation = p.translations[targetLang] ?? p.en;
                  return (
                    <div key={p.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 flex items-start justify-between gap-3">
                      <div className="space-y-1">
                        <p className="text-[10px] font-semibold text-[#1d4ed8] uppercase">{p.category}</p>
                        <p className="text-xs text-slate-600">{p.en}</p>
                        <p className="text-sm font-bold text-[#0b1f3a]">{localTranslation}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => speakText(localTranslation, targetLang)}
                        className="p-2 rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-[#1d4ed8] cursor-pointer shrink-0"
                        title="Speak phrase"
                      >
                        <Volume2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
                {filteredPhrases.length === 0 && (
                  <p className="text-xs text-slate-500">No cached phrases available yet.</p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* REMINDERS TAB */}
        {tab === 'reminders' && (() => {
          const filteredReminders = reminders.filter((rem) => {
            if (reminderFilter === 'all') return true;
            if (reminderFilter === 'completed') return rem.status === 'completed';
            if (reminderFilter === 'snoozed') return rem.status === 'snoozed';
            const delta = Date.parse(rem.dueAt) - nowMs;
            if (reminderFilter === 'due') return rem.status !== 'completed' && delta <= 86400_000;
            return rem.status !== 'completed' && delta > 86400_000;
          });

          return (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <form onSubmit={(e) => void handleCreateReminder(e)} className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-lg font-bold text-[#0b1f3a] flex items-center gap-2">
                    <Bell className="w-5 h-5 text-[#1d4ed8]" /> Add Travel Reminder
                  </h2>
                  {notifPermission !== 'unsupported' && (
                    <button
                      type="button"
                      onClick={handleRequestNotifPermission}
                      className={`inline-flex items-center gap-1 text-[11px] font-medium px-2 py-1 rounded-lg border cursor-pointer ${
                        notifPermission === 'granted'
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-[#1d4ed8]'
                      }`}
                    >
                      {notifPermission === 'granted' ? <Bell className="w-3 h-3" /> : <BellOff className="w-3 h-3" />}
                      {notifPermission === 'granted' ? 'Alerts On' : 'Enable Alerts'}
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => applyQuickReminderPreset('Online check-in opens', 'check-in', 60 * 60 * 1000)}
                    className="text-[11px] font-medium px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:border-[#1d4ed8] text-slate-700 cursor-pointer"
                  >
                    +1h Check-in
                  </button>
                  <button
                    type="button"
                    onClick={() => applyQuickReminderPreset('Leave for airport / station', 'departure', 3 * 60 * 60 * 1000)}
                    className="text-[11px] font-medium px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:border-[#1d4ed8] text-slate-700 cursor-pointer"
                  >
                    +3h Departure
                  </button>
                  <button
                    type="button"
                    onClick={() => applyQuickReminderPreset('Confirm packing & documents', 'packing', 24 * 60 * 60 * 1000)}
                    className="text-[11px] font-medium px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:border-[#1d4ed8] text-slate-700 cursor-pointer"
                  >
                    +1d Packing
                  </button>
                </div>

                {!isFirebaseAuthenticated && (
                  <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                    Sign in to create and manage persisted real-time timezone-aware reminders.
                  </p>
                )}
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">Title</span>
                  <input
                    type="text"
                    required
                    value={rTitle}
                    onChange={(e) => setRTitle(e.target.value)}
                    maxLength={140}
                    placeholder="Online flight check-in opens"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-slate-700">Category</span>
                    <select
                      value={rCategory}
                      onChange={(e) => setRCategory(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                    >
                      {DEFAULT_REMINDER_CATEGORIES.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-slate-700">Timezone</span>
                    <input
                      type="text"
                      value={rTimezone}
                      onChange={(e) => setRTimezone(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono"
                    />
                  </label>
                </div>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">Due Date & Time</span>
                  <input
                    type="datetime-local"
                    required
                    value={rDueAt}
                    onChange={(e) => setRDueAt(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">Notes (optional)</span>
                  <textarea
                    rows={2}
                    value={rNotes}
                    onChange={(e) => setRNotes(e.target.value)}
                    maxLength={300}
                    placeholder="PNR, terminal, or checklist note"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </label>
                <Button type="submit" fullWidth disabled={rBusy || !isFirebaseAuthenticated}>
                  <Plus className="w-4 h-4 mr-1.5" /> {rBusy ? 'Saving...' : 'Save Reminder'}
                </Button>
              </form>

              <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold text-[#0b1f3a]">Real-Time Saved Reminders</h3>
                    <p className="text-[11px] text-slate-500">
                      {streamStatus === 'connected' ? 'Synced live via SSE stream' : 'Offline or awaiting sign-in'}
                      {lastSyncedAt ? ` · Last sync ${new Date(lastSyncedAt).toLocaleTimeString()}` : ''}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        { id: 'all', label: 'All' },
                        { id: 'due', label: 'Due / Overdue' },
                        { id: 'upcoming', label: 'Upcoming' },
                        { id: 'snoozed', label: 'Snoozed' },
                        { id: 'completed', label: 'Done' },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setReminderFilter(f.id)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border cursor-pointer ${
                          reminderFilter === f.id
                            ? 'bg-[#0b1f3a] text-white border-[#0b1f3a]'
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                {!isFirebaseAuthenticated ? (
                  <p className="text-sm text-slate-500">Sign in to view, snooze, complete, or delete reminders.</p>
                ) : filteredReminders.length === 0 ? (
                  <p className="text-sm text-slate-500">
                    {reminders.length === 0 ? 'No reminders yet. Add your first trip alert on the left.' : 'No reminders match this filter.'}
                  </p>
                ) : (
                  <div className="space-y-3">
                    {filteredReminders.map((rem) => {
                      const live = formatDueDeltaLabel(rem.dueAt, rem.status, nowMs);
                      return (
                        <div
                          key={rem.id}
                          className="rounded-xl border border-slate-200 bg-slate-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-600">
                                {rem.category}
                              </span>
                              <span className={`text-[10px] font-semibold font-mono px-2 py-0.5 rounded border ${urgencyBadgeClasses(live.urgency)}`}>
                                {live.urgency === 'overdue' && <AlertTriangle className="w-3 h-3 inline mr-1 -mt-0.5" />}
                                {live.label}
                              </span>
                            </div>
                            <p className={`text-sm font-bold text-[#0b1f3a] ${rem.status === 'completed' ? 'line-through opacity-60' : ''}`}>
                              {rem.title}
                            </p>
                            <p className="text-xs text-slate-500">
                              {new Date(rem.dueAt).toLocaleString()} ({rem.timezone})
                            </p>
                            {rem.notes && <p className="text-xs text-slate-600">{rem.notes}</p>}
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {rem.status !== 'completed' ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => void handleReminderStatus(rem.id, 'snoozed', 15 * 60 * 1000)}
                                  className="px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-[11px] font-medium text-slate-700 hover:border-amber-400 cursor-pointer"
                                  title="Snooze 15 minutes"
                                >
                                  +15m
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleReminderStatus(rem.id, 'snoozed', 2 * 60 * 60 * 1000)}
                                  className="p-2 rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-amber-700 cursor-pointer"
                                  title="Snooze 2 hours"
                                >
                                  <Clock className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleReminderStatus(rem.id, 'completed')}
                                  className="p-2 rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-emerald-700 cursor-pointer"
                                  title="Mark completed"
                                >
                                  <CheckCircle2 className="w-4 h-4" />
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() => void handleReminderStatus(rem.id, 'pending')}
                                className="p-2 rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-[#1d4ed8] cursor-pointer"
                                title="Reopen reminder"
                              >
                                <RotateCcw className="w-4 h-4" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => void handleDeleteReminder(rem.id)}
                              className="p-2 rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-rose-700 cursor-pointer"
                              title="Delete reminder"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          );
        })()}

        {/* CHECKLISTS TAB */}
        {tab === 'checklists' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form onSubmit={(e) => void handleGenerateChecklist(e)} className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
              <h2 className="text-lg font-bold text-[#0b1f3a] flex items-center gap-2">
                <CheckSquare className="w-5 h-5 text-[#1d4ed8]" /> Adaptive Packing Checklist
              </h2>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">Checklist Title</span>
                <input
                  type="text"
                  required
                  value={cTitle}
                  onChange={(e) => setCTitle(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">Destination</span>
                <input
                  type="text"
                  required
                  value={cDest}
                  onChange={(e) => setCDest(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">Trip Style</span>
                <select
                  value={cStyle}
                  onChange={(e) => setCStyle(e.target.value as TripStyle)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  {TRIP_STYLES.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </label>
              <div className="space-y-2 text-xs text-slate-700">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={cIntl} onChange={(e) => setCIntl(e.target.checked)} className="accent-[#1d4ed8]" />
                  International trip (adds passport, visa & adapter items)
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={cWet} onChange={(e) => setCWet(e.target.checked)} className="accent-[#1d4ed8]" />
                  Rain / wet weather expected
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={cCold} onChange={(e) => setCCold(e.target.checked)} className="accent-[#1d4ed8]" />
                  Cold climate expected
                </label>
              </div>
              <Button type="submit" fullWidth disabled={cBusy}>
                {cBusy ? 'Generating...' : 'Generate Checklist'}
              </Button>
              {isFirebaseAuthenticated && savedChecklists.length > 0 && (
                <div className="pt-4 border-t border-slate-100 space-y-2">
                  <p className="text-xs font-semibold text-slate-500 uppercase">Saved Checklists</p>
                  {savedChecklists.map((cl) => (
                    <button
                      key={cl.id}
                      type="button"
                      onClick={() =>
                        setActiveChecklist({
                          id: cl.id,
                          title: `${cl.title} — ${cl.destination}`,
                          items: (cl.itemsJson ?? []).map((item) => ({ ...item, checked: Boolean(item.checked) })),
                        })
                      }
                      className="w-full text-left px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-medium text-[#0b1f3a] cursor-pointer"
                    >
                      {cl.title} · {cl.itemsJson.filter((i) => i.checked).length}/{cl.itemsJson.length} checked
                    </button>
                  ))}
                </div>
              )}
            </form>

            <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-bold text-[#0b1f3a]">
                  {activeChecklist ? activeChecklist.title : 'Generated Checklist'}
                </h3>
                {activeChecklist && (
                  <span className="text-xs font-mono font-semibold text-[#1d4ed8]">
                    {activeChecklist.items.filter((i) => i.checked).length}/{activeChecklist.items.length} packed
                  </span>
                )}
              </div>
              {!activeChecklist ? (
                <p className="text-sm text-slate-500">
                  Configure your destination, trip style, and weather conditions, then click <strong>Generate Checklist</strong>.
                </p>
              ) : (
                <div className="space-y-2">
                  {activeChecklist.items.map((item) => (
                    <label
                      key={item.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 cursor-pointer hover:bg-slate-100"
                    >
                      <span className="flex items-center gap-2.5 text-sm text-[#0b1f3a]">
                        <input
                          type="checkbox"
                          checked={Boolean(item.checked)}
                          onChange={() => void toggleChecklistItem(item.id)}
                          className="accent-[#1d4ed8]"
                        />
                        <span className={item.checked ? 'line-through text-slate-400' : ''}>
                          {item.label}
                        </span>
                      </span>
                      <span className="text-[10px] font-semibold uppercase text-slate-500">
                        {item.category}
                      </span>
                    </label>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
