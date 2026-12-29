import React, { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Bell, Check, Copy, X, CheckCircle2, Info, AlertCircle, MapPin, Building2, Sparkles } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { DESTINATIONS, HOTELS, ACTIVITIES } from '../../data/demoData';
import { filterIndiaCatalog } from '../../data/indiaCatalog';
import { formatINR } from '../../utils/calculations';

import { Eye, EyeOff } from 'lucide-react';
import { mapFirebaseAuthError, validateStrongPassword } from '../../lib/firebase';

export function AuthModal() {
  const {
    authModalOpen,
    authModalMode,
    closeAuthModal,
    openAuthModal,
    signInWithGoogleSession,
    signInWithEmailSession,
    signUpWithEmailSession,
    sendPasswordReset,
  } = useApp();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [error, setError] = useState('');
  const [infoMessage, setInfoMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [resetMode, setResetMode] = useState(false);
  const navigate = useNavigate();

  const switchMode = (mode: 'login' | 'signup') => {
    setError('');
    setInfoMessage('');
    setResetMode(false);
    openAuthModal(mode);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoMessage('');

    const cleanEmail = email.trim();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Please enter a valid email address.');
      return;
    }

    if (resetMode) {
      setSubmitting(true);
      try {
        await sendPasswordReset(cleanEmail);
        setInfoMessage('If an account exists for that email, a password reset link has been sent.');
      } catch (err) {
        setError(mapFirebaseAuthError(err));
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (authModalMode === 'signup') {
      if (name.trim().length < 2) {
        setError('Please enter your full name (at least 2 characters).');
        return;
      }
      const pwErr = validateStrongPassword(password);
      if (pwErr) {
        setError(pwErr);
        return;
      }
    } else if (!password) {
      setError('Please enter your password.');
      return;
    }

    setSubmitting(true);
    try {
      if (authModalMode === 'signup') {
        await signUpWithEmailSession(name.trim(), cleanEmail, password, rememberMe);
        navigate('/verify-email');
      } else {
        await signInWithEmailSession(cleanEmail, password, rememberMe);
      }
      setPassword('');
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const modalTitle = resetMode
    ? 'Reset your password'
    : authModalMode === 'login'
    ? 'Sign in to YatraSaathi AI'
    : 'Create your account';

  const modalSubtitle = resetMode
    ? 'Enter your email address and we will send a password reset link.'
    : 'Every traveler gets a private account for trips, bookings, and documents.';

  return (
    <Modal
      open={authModalOpen}
      onClose={() => {
        setError('');
        setInfoMessage('');
        setResetMode(false);
        setShowPassword(false);
        closeAuthModal();
      }}
      title={modalTitle}
      subtitle={modalSubtitle}
      maxWidthClass="max-w-md"
    >
      {!resetMode && (
        <div className="space-y-4">
          <Button
            type="button"
            variant="outline"
            fullWidth
            size="lg"
            disabled={submitting}
            onClick={() => void signInWithGoogleSession(rememberMe)}
          >
            Continue with Google
          </Button>

          <div className="flex items-center gap-3 text-xs text-slate-400">
            <div className="h-px flex-1 bg-slate-200" />
            <span>or use email and password</span>
            <div className="h-px flex-1 bg-slate-200" />
          </div>
        </div>
      )}

      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 mt-4" noValidate>
        {!resetMode && authModalMode === 'signup' && (
          <div>
            <label htmlFor="auth-name" className="block text-sm font-medium text-[#0b1f3a] mb-1">
              Full Name
            </label>
            <input
              id="auth-name"
              type="text"
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 focus:border-[#1d4ed8] focus:outline-none"
              placeholder="e.g., Aarav Nair"
            />
          </div>
        )}
        <div>
          <label htmlFor="auth-email" className="block text-sm font-medium text-[#0b1f3a] mb-1">
            Email Address
          </label>
          <input
            id="auth-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 focus:border-[#1d4ed8] focus:outline-none"
            placeholder="name@example.com"
          />
        </div>
        {!resetMode && (
          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="auth-password" className="block text-sm font-medium text-[#0b1f3a]">
                Password
              </label>
              {authModalMode === 'login' && (
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setInfoMessage('');
                    setResetMode(true);
                  }}
                  className="text-xs text-[#1d4ed8] hover:underline cursor-pointer"
                >
                  Forgot password?
                </button>
              )}
            </div>
            <div className="relative">
              <input
                id="auth-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete={authModalMode === 'signup' ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full pl-3.5 pr-10 py-2.5 text-sm rounded-lg border border-slate-300 focus:border-[#1d4ed8] focus:outline-none"
                placeholder={authModalMode === 'signup' ? 'Minimum 12 characters' : 'Enter your password'}
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>
        )}

        {!resetMode && (
          <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="rounded border-slate-300 text-[#1d4ed8] focus:ring-[#1d4ed8]"
            />
            Keep me signed in on this trusted device
          </label>
        )}

        {error && (
          <p role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
            {error}
          </p>
        )}
        {infoMessage && (
          <p role="status" className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
            {infoMessage}
          </p>
        )}

        <Button type="submit" fullWidth size="lg" disabled={submitting}>
          {submitting
            ? 'Please wait...'
            : resetMode
            ? 'Send Reset Link'
            : authModalMode === 'login'
            ? 'Sign In'
            : 'Create Account'}
        </Button>

        <div className="pt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 border-t border-slate-100">
          {resetMode ? (
            <button
              type="button"
              onClick={() => {
                setResetMode(false);
                setError('');
                setInfoMessage('');
              }}
              className="text-[#1d4ed8] hover:underline font-medium cursor-pointer"
            >
              Back to Sign In
            </button>
          ) : (
            <button
              type="button"
              onClick={() => switchMode(authModalMode === 'login' ? 'signup' : 'login')}
              className="text-[#1d4ed8] hover:underline font-medium cursor-pointer"
            >
              {authModalMode === 'login' ? 'Need an account? Sign up' : 'Already have an account? Sign in'}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              closeAuthModal();
              navigate(authModalMode === 'signup' ? '/signup' : '/login');
            }}
            className="text-slate-600 hover:text-[#0b1f3a] hover:underline cursor-pointer"
          >
            Open full page
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function GlobalSearchModal() {
  const { searchModalOpen, setSearchModalOpen } = useApp();
  const [query, setQuery] = useState('');
  const navigate = useNavigate();

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const destMatches = DESTINATIONS.filter(
      (d) => !q || d.name.toLowerCase().includes(q) || d.stateOrCountry.toLowerCase().includes(q)
    ).slice(0, 4);
    const indiaMatches = q
      ? filterIndiaCatalog({ query: q }).slice(0, 5)
      : filterIndiaCatalog({ popularOnly: true }).slice(0, 4);
    const hotelMatches = HOTELS.filter(
      (h) => !q || h.name.toLowerCase().includes(q) || h.city.toLowerCase().includes(q)
    ).slice(0, 3);
    const actMatches = ACTIVITIES.filter(
      (a) => !q || a.title.toLowerCase().includes(q) || a.destinationName.toLowerCase().includes(q)
    ).slice(0, 3);
    return { destMatches, indiaMatches, hotelMatches, actMatches };
  }, [query]);

  const go = (path: string) => {
    setSearchModalOpen(false);
    setQuery('');
    navigate(path);
  };

  return (
    <Modal
      open={searchModalOpen}
      onClose={() => setSearchModalOpen(false)}
      title="Quick Search"
      subtitle="Search any Indian state/city/town, global destination, stay, or activity."
      maxWidthClass="max-w-xl"
    >
      <div className="relative mb-5">
        <Search className="w-4.5 h-4.5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="search"
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search Araku Valley, Lambasingi, Shillong, Tokyo, Munnar..."
          className="w-full pl-10 pr-4 py-3 text-sm rounded-xl border border-slate-300 focus:border-[#1d4ed8] focus:outline-none"
        />
      </div>

      <div className="space-y-5">
        <div>
          <p className="text-xs font-semibold text-slate-500 mb-2">Destinations</p>
          <div className="space-y-1">
            {results.destMatches.map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => go(`/explore/${d.id}`)}
                className="w-full flex items-center justify-between px-3 py-2.5 rounded-lg hover:bg-slate-50 text-left cursor-pointer"
              >
                <span className="flex items-center gap-2.5 text-sm font-medium text-[#0b1f3a]">
                  <MapPin className="w-4 h-4 text-[#1d4ed8]" />
                  {d.name} <span className="text-slate-400 font-normal">· {d.stateOrCountry}</span>
                </span>
                <span className="text-xs font-mono tabular-nums text-slate-500">
                  {formatINR(d.avgDailyBudgetINR)}/day
                </span>
              </button>
            ))}
          </div>
        </div>

        <div>
          <p className="text-xs font-semibold text-slate-500 mb-2">Hotels & Stays</p>
          <div className="space-y-1">
            {results.hotelMatches.map((h) => (
              <button
                key={h.id}
                type="button"
                onClick={() => go(`/hotels/${h.id}`)}
                className="w-full flex items-center justify-between px-3 py-2.5 rounded-lg hover:bg-slate-50 text-left cursor-pointer"
              >
                <span className="flex items-center gap-2.5 text-sm font-medium text-[#0b1f3a]">
                  <Building2 className="w-4 h-4 text-slate-500" />
                  {h.name} <span className="text-slate-400 font-normal">· {h.city}</span>
                </span>
                <span className="text-xs font-mono tabular-nums text-slate-500">
                  {formatINR(h.pricePerNightINR)}/nt
                </span>
              </button>
            ))}
          </div>
        </div>

        <div>
          <p className="text-xs font-semibold text-slate-500 mb-2">Activities</p>
          <div className="space-y-1">
            {results.actMatches.map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => go('/activities')}
                className="w-full flex items-center justify-between px-3 py-2.5 rounded-lg hover:bg-slate-50 text-left cursor-pointer"
              >
                <span className="flex items-center gap-2.5 text-sm font-medium text-[#0b1f3a]">
                  <Sparkles className="w-4 h-4 text-slate-500" />
                  {a.title}
                </span>
                <span className="text-xs font-mono tabular-nums text-slate-500">
                  {formatINR(a.priceINR)}
                </span>
              </button>
            ))}
          </div>
        </div>

        {results.indiaMatches.length > 0 && (
          <div>
            <p className="text-xs font-semibold text-slate-500 mb-2">All-India Catalog (28 States & 8 UTs)</p>
            <div className="space-y-1">
              {results.indiaMatches.map((entry) => (
                <button
                  key={entry.slug}
                  type="button"
                  onClick={() => go(`/planner?destination=${encodeURIComponent(`${entry.name}, ${entry.stateName}`)}`)}
                  className="w-full flex items-center justify-between px-3 py-2.5 rounded-lg hover:bg-slate-50 text-left cursor-pointer"
                >
                  <span className="flex items-center gap-2.5 text-sm font-medium text-[#0b1f3a]">
                    <MapPin className="w-4 h-4 text-emerald-600" />
                    {entry.name} <span className="text-slate-400 font-normal">· {entry.district}, {entry.stateName}</span>
                  </span>
                  <span className="text-xs font-mono tabular-nums text-slate-500">
                    {formatINR(entry.avgDailyBudgetINR)}/day
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {results.destMatches.length === 0 &&
          results.indiaMatches.length === 0 &&
          results.hotelMatches.length === 0 &&
          results.actMatches.length === 0 && (
            <div className="text-center py-6 space-y-2">
              <p className="text-sm text-slate-500">
                "{query}" is not in the quick index yet — you can still plan it directly.
              </p>
              <button
                type="button"
                onClick={() => go(`/planner?destination=${encodeURIComponent(query)}`)}
                className="text-xs font-semibold text-[#1d4ed8] hover:underline cursor-pointer"
              >
                Open Trip Planner for "{query}" →
              </button>
            </div>
          )}
      </div>
    </Modal>
  );
}

export function NotificationsDrawer() {
  const { notifications, notificationsOpen, setNotificationsOpen, markNotificationRead, markAllNotificationsRead } = useApp();

  if (!notificationsOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#061326]/45 backdrop-blur-[2px] flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Notifications"
      onClick={(e) => {
        if (e.target === e.currentTarget) setNotificationsOpen(false);
      }}
    >
      <div className="w-full max-w-sm bg-white h-full shadow-2xl flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <Bell className="w-4.5 h-4.5 text-[#1d4ed8]" />
            <h2 className="text-base font-semibold text-[#0b1f3a]">Notifications</h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={markAllNotificationsRead}
              className="text-xs font-medium text-[#1d4ed8] hover:underline cursor-pointer"
            >
              Mark all read
            </button>
            <button
              type="button"
              onClick={() => setNotificationsOpen(false)}
              aria-label="Close notifications"
              className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-4.5 h-4.5" />
            </button>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
          {notifications.length === 0 ? (
            <div className="px-5 py-12 text-center space-y-1.5">
              <Bell className="w-6 h-6 text-slate-300 mx-auto" />
              <p className="text-sm font-medium text-slate-700">No notifications yet</p>
              <p className="text-xs text-slate-400">
                Live traffic alerts and trip updates will appear here.
              </p>
            </div>
          ) : (
            notifications.map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => markNotificationRead(n.id)}
                className={`w-full text-left px-5 py-4 hover:bg-slate-50 transition-colors cursor-pointer ${
                  n.read ? 'bg-white' : n.type === 'traffic' ? 'bg-amber-50/70' : 'bg-[#eff6ff]/60'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-[#0b1f3a]">{n.title}</p>
                  {!n.read && (
                    <span
                      className={`text-[11px] font-medium shrink-0 ${
                        n.type === 'traffic' ? 'text-amber-700' : 'text-[#1d4ed8]'
                      }`}
                    >
                      New
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">{n.message}</p>
                <p className="text-[11px] text-slate-400 mt-1.5">
                  {n.timestamp} · {n.type === 'traffic' ? 'Live Google Routes traffic' : 'Trip update'}
                </p>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

export function ShareTripModal() {
  const { shareTripTarget, setShareTripTarget, showToast } = useApp();
  const [copied, setCopied] = useState(false);

  if (!shareTripTarget) return null;

  const summary = `YatraSaathi AI Plan: ${shareTripTarget.title}\nRoute: ${shareTripTarget.origin} → ${shareTripTarget.destinationName}\nDates: ${shareTripTarget.departureDate} to ${shareTripTarget.returnDate} (${shareTripTarget.days}D/${shareTripTarget.nights}N)\nBudget: ${formatINR(shareTripTarget.totalBudgetINR)} · Travelers: ${shareTripTarget.adults} Adult(s)${shareTripTarget.children ? `, ${shareTripTarget.children} Child(ren)` : ''}\nStay: ${shareTripTarget.selectedHotel.name}\nTransport: ${shareTripTarget.selectedTransport.title}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(summary);
      setCopied(true);
      showToast('Trip summary copied to clipboard.', 'success');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast('Select and copy the summary text manually.', 'info');
    }
  };

  return (
    <Modal
      open={Boolean(shareTripTarget)}
      onClose={() => setShareTripTarget(null)}
      title="Share Trip Summary"
      subtitle="Copy this formatted demonstration itinerary summary to share with companions."
      maxWidthClass="max-w-lg"
    >
      <div className="space-y-4">
        <pre className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs font-mono text-slate-700 whitespace-pre-wrap leading-relaxed">
          {summary}
        </pre>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={() => setShareTripTarget(null)}>
            Close
          </Button>
          <Button variant="primary" onClick={handleCopy}>
            {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            {copied ? 'Copied' : 'Copy Summary'}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

export function ToastContainer() {
  const { toasts, dismissToast } = useApp();
  if (toasts.length === 0) return null;

  return (
    <div className="fixed top-20 right-5 z-[70] flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0">
      {toasts.map((t) => (
        <div
          key={t.id}
          role="status"
          className="pointer-events-auto flex items-start gap-2.5 px-4 py-3 rounded-xl bg-[#0b1f3a] text-white text-sm shadow-xl border border-white/10"
        >
          {t.type === 'success' ? (
            <CheckCircle2 className="w-4.5 h-4.5 text-emerald-400 shrink-0 mt-0.5" />
          ) : t.type === 'error' ? (
            <AlertCircle className="w-4.5 h-4.5 text-red-400 shrink-0 mt-0.5" />
          ) : (
            <Info className="w-4.5 h-4.5 text-sky-400 shrink-0 mt-0.5" />
          )}
          <span className="flex-1 leading-snug">{t.message}</span>
          <button
            type="button"
            onClick={() => dismissToast(t.id)}
            aria-label="Dismiss message"
            className="text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ))}
    </div>
  );
}
