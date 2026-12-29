import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Camera,
  Globe,
  Stamp,
  Plus,
  Trash2,
  Lock,
  Eye,
  Upload,
  Sparkles,
  AlertCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiClient } from '../services/apiClient';
import { Button } from '../components/ui/Button';

type PassportTab = 'passport' | 'journal' | 'lens';

interface JournalEntry {
  id: string;
  title: string;
  destinationName: string;
  countryCode: string;
  visitDate: string;
  story: string;
  highlights: string[];
  rating: number | null;
  visibility: 'PRIVATE' | 'PUBLIC';
  createdAt: string;
}

export function PassportPage() {
  const { isFirebaseAuthenticated, openAuthModal, showToast } = useApp();
  const [tab, setTab] = useState<PassportTab>('passport');

  const [stats, setStats] = useState({
    totalTrips: 0,
    completedTrips: 0,
    confirmedBookings: 0,
    destinationsVisited: 0,
    countriesCount: 0,
    journalEntries: 0,
  });
  const [stamps, setStamps] = useState<Array<{ destinationName: string; source: string }>>([]);
  const [sourceNote, setSourceNote] = useState('');

  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [form, setForm] = useState({
    title: '',
    destinationName: '',
    countryCode: 'IN',
    visitDate: '',
    story: '',
    visibility: 'PRIVATE' as 'PRIVATE' | 'PUBLIC',
  });
  const [saving, setSaving] = useState(false);

  // AI Camera Landmark Discovery
  const [selectedFile, setSelectedFile] = useState<{ mimeType: string; base64Data: string; preview: string; name: string } | null>(null);
  const [consentVision, setConsentVision] = useState(false);
  const [optionalHint, setOptionalHint] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [visionResult, setVisionResult] = useState<{
    analysis: {
      likelyLandmark: string;
      location: string;
      confidence: string;
      historySummary: string;
      nearbySuggestions: string[];
      uncertaintyNote: string;
    };
    disclaimer: string;
  } | null>(null);

  useEffect(() => {
    if (!isFirebaseAuthenticated) {
      setStamps([]);
      setEntries([]);
      return;
    }
    apiClient
      .getPassportSummary()
      .then((res) => {
        setStats(res.stats);
        setStamps(res.stamps);
        setSourceNote(res.sourceNote);
      })
      .catch(() => {});
    apiClient
      .getJournalEntries()
      .then((res) => setEntries(res.entries))
      .catch(() => {});
  }, [isFirebaseAuthenticated]);

  const handleAddEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isFirebaseAuthenticated) {
      openAuthModal('login');
      return;
    }
    setSaving(true);
    try {
      await apiClient.createJournalEntry(form);
      const [jRes, pRes] = await Promise.all([apiClient.getJournalEntries(), apiClient.getPassportSummary()]);
      setEntries(jRes.entries);
      setStats(pRes.stats);
      setStamps(pRes.stamps);
      setForm({ title: '', destinationName: '', countryCode: 'IN', visitDate: '', story: '', visibility: 'PRIVATE' });
      showToast('Journal memory saved.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not save memory.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteEntry = async (id: string) => {
    try {
      await apiClient.deleteJournalEntry(id);
      setEntries((prev) => prev.filter((e) => e.id !== id));
      showToast('Journal entry removed.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not delete entry.', 'error');
    }
  };

  const handleImagePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      showToast('Please select a JPEG, PNG, or WebP image.', 'error');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      showToast('Please select an image smaller than 4 MB.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      setSelectedFile({
        mimeType: file.type,
        base64Data: dataUrl,
        preview: dataUrl,
        name: file.name,
      });
      setVisionResult(null);
    };
    reader.readAsDataURL(file);
  };

  const handleAnalyzeLandmark = async () => {
    if (!isFirebaseAuthenticated) {
      openAuthModal('login');
      return;
    }
    if (!selectedFile || !consentVision) {
      showToast('Please choose an image and confirm consent before analyzing.', 'info');
      return;
    }
    setAnalyzing(true);
    try {
      const res = await apiClient.identifyLandmark({
        mimeType: selectedFile.mimeType,
        base64Data: selectedFile.base64Data,
        userConsentToProcess: true,
        optionalHint: optionalHint.trim() || undefined,
      });
      setVisionResult(res);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Landmark analysis unavailable.', 'error');
    } finally {
      setAnalyzing(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-8">
      <section className="rounded-2xl bg-[#0b1f3a] text-white p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-blue-300">
            <BookOpen className="w-4 h-4" />
            Digital Travel Passport, Journal & AI Lens
          </div>
          <h1
            className="text-2xl sm:text-3xl font-bold tracking-tight"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Your Journeys, Stamps & Landmark Discovery
          </h1>
          <p className="text-sm text-slate-300">
            {sourceNote ||
              'Private travel statistics derived strictly from your saved trips, confirmed bookings, and personal memories.'}
          </p>
        </div>

        <div className="inline-flex rounded-xl bg-white/10 p-1 shrink-0">
          {[
            { id: 'passport', label: 'Passport', icon: Stamp },
            { id: 'journal', label: 'Journal', icon: BookOpen },
            { id: 'lens', label: 'AI Lens', icon: Camera },
          ].map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id as PassportTab)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                tab === id ? 'bg-white text-[#0b1f3a]' : 'text-slate-200 hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          ))}
        </div>
      </section>

      {!isFirebaseAuthenticated && tab !== 'lens' && (
        <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center space-y-3">
          <Lock className="w-8 h-8 text-slate-400 mx-auto" />
          <h2 className="text-lg font-bold text-[#0b1f3a]">Sign in to unlock your private passport</h2>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            Your stamps, travel stats, and journal memories are stored privately per account in PostgreSQL with strict ownership checks.
          </p>
          <Button variant="primary" size="sm" onClick={() => openAuthModal('login')}>
            Sign In
          </Button>
        </div>
      )}

      {/* Passport Tab */}
      {isFirebaseAuthenticated && tab === 'passport' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
            {[
              { label: 'Total Trips', value: stats.totalTrips },
              { label: 'Completed', value: stats.completedTrips },
              { label: 'Confirmed Bookings', value: stats.confirmedBookings },
              { label: 'Destinations', value: stats.destinationsVisited },
              { label: 'Countries Logged', value: stats.countriesCount },
              { label: 'Journal Memories', value: stats.journalEntries },
            ].map((stat) => (
              <div key={stat.label} className="bg-white rounded-xl border border-slate-200 p-4">
                <p className="text-xs text-slate-500">{stat.label}</p>
                <p className="text-2xl font-bold text-[#0b1f3a] mt-1 tabular-nums">{stat.value}</p>
              </div>
            ))}
          </div>

          <section className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
            <h2 className="text-lg font-bold text-[#0b1f3a] flex items-center gap-2">
              <Globe className="w-5 h-5 text-[#1d4ed8]" />
              Destination Stamps
            </h2>
            {stamps.length === 0 ? (
              <p className="text-sm text-slate-500">
                No destination stamps yet. Save a trip or write a journal entry to earn your first verified stamp.
              </p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                {stamps.map((s) => (
                  <div
                    key={s.destinationName}
                    className="rounded-xl border-2 border-dashed border-[#1d4ed8]/40 bg-[#eff6ff]/60 p-4 text-center"
                  >
                    <Stamp className="w-6 h-6 text-[#1d4ed8] mx-auto mb-1.5" />
                    <p className="text-sm font-bold text-[#0b1f3a] truncate">{s.destinationName}</p>
                    <p className="text-[11px] uppercase tracking-wider text-slate-500 mt-0.5">
                      {s.source === 'journal' ? 'Journal Entry' : 'Saved Trip'}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Journal Tab */}
      {isFirebaseAuthenticated && tab === 'journal' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={handleAddEntry}
            className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 h-fit"
          >
            <h2 className="text-base font-bold text-[#0b1f3a]">Add Travel Memory</h2>
            <input
              required
              type="text"
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              placeholder="Memory title"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                required
                type="text"
                value={form.destinationName}
                onChange={(e) => setForm((f) => ({ ...f, destinationName: e.target.value }))}
                placeholder="City / Place"
                className="px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
              />
              <input
                type="text"
                maxLength={3}
                value={form.countryCode}
                onChange={(e) => setForm((f) => ({ ...f, countryCode: e.target.value.toUpperCase() }))}
                placeholder="IN"
                className="px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
              />
            </div>
            <input
              type="date"
              value={form.visitDate}
              onChange={(e) => setForm((f) => ({ ...f, visitDate: e.target.value }))}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
            />
            <textarea
              rows={4}
              value={form.story}
              onChange={(e) => setForm((f) => ({ ...f, story: e.target.value }))}
              placeholder="Write your travel notes, food highlights, or tips..."
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
            />
            <select
              value={form.visibility}
              onChange={(e) => setForm((f) => ({ ...f, visibility: e.target.value as 'PRIVATE' | 'PUBLIC' }))}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
            >
              <option value="PRIVATE">Private (only me)</option>
              <option value="PUBLIC">Public (community-ready)</option>
            </select>
            <Button type="submit" variant="primary" size="sm" fullWidth disabled={saving}>
              <Plus className="w-4 h-4 mr-1.5" />
              Save Memory
            </Button>
          </form>

          <div className="lg:col-span-2 space-y-4">
            {entries.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
                No journal memories yet. Add your first trip reflection on the left.
              </div>
            ) : (
              entries.map((entry) => (
                <article
                  key={entry.id}
                  className="bg-white rounded-2xl border border-slate-200 p-5 space-y-2"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-base font-bold text-[#0b1f3a]">{entry.title}</h3>
                      <p className="text-xs text-slate-500 flex items-center gap-2 mt-0.5">
                        <span>
                          {entry.destinationName}, {entry.countryCode}
                        </span>
                        {entry.visitDate && <span>· {entry.visitDate}</span>}
                        <span className="inline-flex items-center gap-1">
                          {entry.visibility === 'PRIVATE' ? (
                            <Lock className="w-3 h-3" />
                          ) : (
                            <Eye className="w-3 h-3" />
                          )}
                          {entry.visibility}
                        </span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteEntry(entry.id)}
                      aria-label={`Delete ${entry.title}`}
                      className="p-2 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  {entry.story && <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">{entry.story}</p>}
                </article>
              ))
            )}
          </div>
        </div>
      )}

      {/* AI Camera Landmark Discovery Tab */}
      {tab === 'lens' && (
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
            <div className="space-y-1">
              <h2 className="text-lg font-bold text-[#0b1f3a] flex items-center gap-2">
                <Camera className="w-5 h-5 text-[#1d4ed8]" />
                AI Camera Landmark Discovery
              </h2>
              <p className="text-xs text-slate-500">
                Upload a JPEG, PNG, or WebP landmark photo (max 4 MB). Processed strictly in memory on the server and never stored.
              </p>
            </div>

            <label className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 hover:bg-slate-100 transition-colors p-6 cursor-pointer text-center gap-2">
              {selectedFile ? (
                <img
                  src={selectedFile.preview}
                  alt="Selected landmark preview"
                  className="max-h-56 rounded-lg object-contain"
                />
              ) : (
                <>
                  <Upload className="w-7 h-7 text-slate-400" />
                  <span className="text-sm font-medium text-[#0b1f3a]">Click to choose a photo</span>
                  <span className="text-xs text-slate-500">JPEG, PNG, or WebP up to 4 MB</span>
                </>
              )}
              <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handleImagePick} className="sr-only" />
            </label>

            <input
              type="text"
              value={optionalHint}
              onChange={(e) => setOptionalHint(e.target.value)}
              placeholder="Optional hint (e.g. Rajasthan or South India)"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
            />

            <label className="flex items-start gap-2.5 text-xs text-slate-600 bg-blue-50 border border-blue-200 rounded-lg p-3 cursor-pointer">
              <input
                type="checkbox"
                checked={consentVision}
                onChange={(e) => setConsentVision(e.target.checked)}
                className="mt-0.5 rounded border-blue-400"
              />
              <span>
                I consent to sending this image securely for AI landmark recognition. YatraSaathi AI does not save the image.
              </span>
            </label>

            <Button
              type="button"
              variant="primary"
              fullWidth
              disabled={analyzing || !selectedFile}
              onClick={handleAnalyzeLandmark}
            >
              <Sparkles className="w-4 h-4 mr-1.5" />
              {analyzing ? 'Analyzing Landmark...' : 'Identify Likely Landmark'}
            </Button>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
            <h3 className="text-base font-bold text-[#0b1f3a]">Recognition Result</h3>
            {!visionResult ? (
              <p className="text-sm text-slate-500">
                Upload a photo and confirm consent to receive an AI-generated landmark estimate, brief historical context, and nearby suggestions.
              </p>
            ) : (
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h4 className="text-xl font-bold text-[#0b1f3a]">{visionResult.analysis.likelyLandmark}</h4>
                    <p className="text-sm text-slate-600">{visionResult.analysis.location}</p>
                  </div>
                  <span className="text-xs font-semibold uppercase px-2.5 py-1 rounded-md bg-blue-50 text-[#1d4ed8] border border-blue-200">
                    {visionResult.analysis.confidence} confidence
                  </span>
                </div>
                <p className="text-sm text-slate-700 leading-relaxed">{visionResult.analysis.historySummary}</p>
                {visionResult.analysis.nearbySuggestions?.length > 0 && (
                  <div>
                    <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1.5">
                      Nearby Suggestions
                    </p>
                    <ul className="list-disc list-inside text-sm text-slate-700 space-y-1">
                      {visionResult.analysis.nearbySuggestions.map((s, i) => (
                        <li key={i}>{s}</li>
                      ))}
                    </ul>
                  </div>
                )}
                <div className="rounded-lg bg-amber-50 border border-amber-200 p-3 flex gap-2 text-xs text-amber-900">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-medium">{visionResult.analysis.uncertaintyNote}</p>
                    <p className="mt-1 opacity-90">{visionResult.disclaimer}</p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
