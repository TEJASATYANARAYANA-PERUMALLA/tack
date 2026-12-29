import React, { useEffect, useState } from 'react';
import {
  ShieldAlert,
  Phone,
  Search,
  UserPlus,
  Trash2,
  MapPin,
  ExternalLink,
  CheckCircle2,
  AlertTriangle,
  Lock,
  StopCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiClient } from '../services/apiClient';
import { Button } from '../components/ui/Button';

interface EmergencyResource {
  countryCode: string;
  countryName: string;
  universal: string;
  police: string;
  ambulance: string;
  fire: string;
  touristHelpline: string;
  womenHelpline?: string;
  officialNote: string;
  sourceUrl: string;
}

interface EmergencyContact {
  id: string;
  name: string;
  relationship: string;
  phone: string;
  email: string;
  countryCode: string;
  isPrimary: boolean;
}

interface LocationShareSession {
  id: string;
  shareLabel: string;
  status: string;
  consentGranted: boolean;
  expiresAt: string;
  revokedAt: string | null;
  createdAt: string;
}

export function SafetyPage() {
  const { isFirebaseAuthenticated, openAuthModal, showToast } = useApp();
  const [query, setQuery] = useState('');
  const [resources, setResources] = useState<EmergencyResource[]>([]);
  const [disclaimer, setDisclaimer] = useState('');
  const [loadingResources, setLoadingResources] = useState(true);

  const [contacts, setContacts] = useState<EmergencyContact[]>([]);
  const [shares, setShares] = useState<LocationShareSession[]>([]);
  const [contactForm, setContactForm] = useState({
    name: '',
    relationship: 'Family',
    phone: '',
    email: '',
    isPrimary: false,
  });
  const [shareLabel, setShareLabel] = useState('Evening Transit Check-In');
  const [durationMinutes, setDurationMinutes] = useState(120);
  const [consentChecked, setConsentChecked] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setLoadingResources(true);
    apiClient
      .getSafetyResources(query.trim() || undefined)
      .then((res) => {
        setResources(res.resources);
        setDisclaimer(res.disclaimer);
      })
      .catch(() => setResources([]))
      .finally(() => setLoadingResources(false));
  }, [query]);

  useEffect(() => {
    if (!isFirebaseAuthenticated) {
      setContacts([]);
      setShares([]);
      return;
    }
    apiClient
      .getEmergencyContacts()
      .then((res) => setContacts(res.contacts))
      .catch(() => {});
    apiClient
      .getLocationShares()
      .then((res) => setShares(res.sessions))
      .catch(() => {});
  }, [isFirebaseAuthenticated]);

  const handleAddContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isFirebaseAuthenticated) {
      openAuthModal('login');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiClient.addEmergencyContact(contactForm);
      setContacts((prev) => [res.contact, ...prev]);
      setContactForm({ name: '', relationship: 'Family', phone: '', email: '', isPrimary: false });
      showToast('Trusted emergency contact saved.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not save contact.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteContact = async (id: string) => {
    try {
      await apiClient.deleteEmergencyContact(id);
      setContacts((prev) => prev.filter((c) => c.id !== id));
      showToast('Emergency contact removed.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to remove contact.', 'error');
    }
  };

  const handleStartShare = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isFirebaseAuthenticated) {
      openAuthModal('login');
      return;
    }
    if (!consentChecked) {
      showToast('Please explicitly confirm consent before starting a location share session.', 'info');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiClient.createLocationShare({
        shareLabel,
        durationMinutes,
        consentGranted: true,
      });
      setShares((prev) => [
        {
          ...res.session,
          revokedAt: null,
          createdAt: new Date().toISOString(),
        },
        ...prev,
      ]);
      setConsentChecked(false);
      showToast(res.note, 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not create session.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRevokeShare = async (id: string) => {
    try {
      const res = await apiClient.revokeLocationShare(id);
      setShares((prev) =>
        prev.map((s) => (s.id === id ? { ...s, status: res.session.status, revokedAt: res.session.revokedAt } : s))
      );
      showToast('Location sharing session revoked immediately.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not revoke session.', 'error');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-8">
      {/* Header Banner */}
      <section className="rounded-2xl bg-[#0b1f3a] text-white p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-rose-300">
            <ShieldAlert className="w-4 h-4" />
            Travel Safety & Emergency Center
          </div>
          <h1
            className="text-2xl sm:text-3xl font-bold tracking-tight"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Official Emergency Numbers & Consent-Based Safety
          </h1>
          <p className="text-sm text-slate-300 leading-relaxed">
            {disclaimer ||
              'Access verified emergency numbers across India and major global destinations. YatraSaathi AI never contacts services or shares your location without your explicit action.'}
          </p>
        </div>
        <a
          href="tel:112"
          className="inline-flex items-center justify-center gap-2.5 px-5 py-3.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-semibold text-sm shadow-lg transition-colors shrink-0"
        >
          <Phone className="w-4 h-4" />
          India Emergency: 112
        </a>
      </section>

      {/* Official Emergency Numbers */}
      <section className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-[#0b1f3a]">Verified Emergency Directory</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Official government reference numbers for India and key international travel hubs.
            </p>
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter country (e.g. India, Japan)"
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
            />
          </div>
        </div>

        {loadingResources ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-40 rounded-xl bg-slate-100 animate-pulse" />
            ))}
          </div>
        ) : resources.length === 0 ? (
          <p className="text-sm text-slate-500 py-6 text-center">
            No matching country in our verified emergency reference yet. Always confirm local emergency numbers with the official embassy or hotel reception.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {resources.map((r) => (
              <article
                key={r.countryCode}
                className="rounded-xl border border-slate-200 p-4 space-y-3 hover:border-slate-300 transition-colors"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-semibold text-[#0b1f3a]">{r.countryName}</h3>
                    <p className="text-xs text-slate-500">{r.officialNote}</p>
                  </div>
                  <span className="text-xs font-bold px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-200 shrink-0">
                    {r.universal}
                  </span>
                </div>
                <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs">
                  <dt className="text-slate-500">Police</dt>
                  <dd className="font-medium text-[#0b1f3a] text-right">{r.police}</dd>
                  <dt className="text-slate-500">Ambulance</dt>
                  <dd className="font-medium text-[#0b1f3a] text-right">{r.ambulance}</dd>
                  <dt className="text-slate-500">Fire</dt>
                  <dd className="font-medium text-[#0b1f3a] text-right">{r.fire}</dd>
                  <dt className="text-slate-500">Tourist Helpline</dt>
                  <dd className="font-medium text-[#0b1f3a] text-right break-words">
                    {r.touristHelpline}
                  </dd>
                  {r.womenHelpline && (
                    <>
                      <dt className="text-slate-500">Women Helpline</dt>
                      <dd className="font-medium text-[#0b1f3a] text-right">{r.womenHelpline}</dd>
                    </>
                  )}
                </dl>
                <a
                  href={r.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#1d4ed8] hover:underline"
                >
                  Official source
                  <ExternalLink className="w-3 h-3" />
                </a>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Personal Safety: Contacts + Consent-Based Location Sharing */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Trusted Emergency Contacts */}
        <section className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-[#0b1f3a]">Trusted Emergency Contacts</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Stored privately under your account (max 10 contacts). Never shared publicly.
              </p>
            </div>
            <Lock className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
          </div>

          {!isFirebaseAuthenticated ? (
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-5 text-center space-y-3">
              <p className="text-sm text-slate-600">
                Sign in to save your private emergency contacts securely in the database.
              </p>
              <Button variant="primary" size="sm" onClick={() => openAuthModal('login')}>
                Sign In to Manage Contacts
              </Button>
            </div>
          ) : (
            <>
              <form onSubmit={handleAddContact} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  required
                  type="text"
                  value={contactForm.name}
                  onChange={(e) => setContactForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="Full name"
                  className="px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
                />
                <input
                  required
                  type="text"
                  value={contactForm.relationship}
                  onChange={(e) => setContactForm((f) => ({ ...f, relationship: e.target.value }))}
                  placeholder="Relationship (e.g. Family)"
                  className="px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
                />
                <input
                  required
                  type="tel"
                  value={contactForm.phone}
                  onChange={(e) => setContactForm((f) => ({ ...f, phone: e.target.value }))}
                  placeholder="+91 98765 43210"
                  className="px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
                />
                <input
                  type="email"
                  value={contactForm.email}
                  onChange={(e) => setContactForm((f) => ({ ...f, email: e.target.value }))}
                  placeholder="Email (optional)"
                  className="px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
                />
                <div className="sm:col-span-2 flex items-center justify-between gap-3">
                  <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={contactForm.isPrimary}
                      onChange={(e) => setContactForm((f) => ({ ...f, isPrimary: e.target.checked }))}
                      className="rounded border-slate-300"
                    />
                    Mark as primary contact
                  </label>
                  <Button type="submit" variant="primary" size="sm" disabled={submitting}>
                    <UserPlus className="w-4 h-4 mr-1.5" />
                    Add Contact
                  </Button>
                </div>
              </form>

              <div className="space-y-2 pt-2 border-t border-slate-100">
                {contacts.length === 0 ? (
                  <p className="text-xs text-slate-500 py-3">No emergency contacts added yet.</p>
                ) : (
                  contacts.map((c) => (
                    <div
                      key={c.id}
                      className="flex items-center justify-between gap-3 p-3 rounded-lg bg-slate-50 border border-slate-200"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#0b1f3a] truncate">
                          {c.name}{' '}
                          <span className="text-xs font-normal text-slate-500">({c.relationship})</span>
                        </p>
                        <p className="text-xs text-slate-600">{c.phone}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteContact(c.id)}
                        aria-label={`Remove ${c.name}`}
                        className="p-2 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </>
          )}
        </section>

        {/* Consent-Based Temporary Location Sharing */}
        <section className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-5">
          <div>
            <h2 className="text-lg font-bold text-[#0b1f3a]">Consent-Based Journey Check-In</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Start an expiring sharing session record with explicit consent. Revoke anytime.
            </p>
          </div>

          {!isFirebaseAuthenticated ? (
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-5 text-center space-y-3">
              <p className="text-sm text-slate-600">
                Sign in to create or revoke temporary journey check-in sessions.
              </p>
              <Button variant="primary" size="sm" onClick={() => openAuthModal('login')}>
                Sign In to Manage Check-Ins
              </Button>
            </div>
          ) : (
            <>
              <form onSubmit={handleStartShare} className="space-y-3">
                <input
                  required
                  type="text"
                  value={shareLabel}
                  onChange={(e) => setShareLabel(e.target.value)}
                  placeholder="Session label (e.g. Airport Cab)"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
                />
                <select
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
                >
                  <option value={30}>Expire after 30 minutes</option>
                  <option value={60}>Expire after 1 hour</option>
                  <option value={120}>Expire after 2 hours</option>
                  <option value={480}>Expire after 8 hours</option>
                  <option value={1440}>Expire after 24 hours</option>
                </select>
                <label className="flex items-start gap-2.5 text-xs text-slate-600 cursor-pointer bg-amber-50 border border-amber-200 rounded-lg p-3">
                  <input
                    type="checkbox"
                    checked={consentChecked}
                    onChange={(e) => setConsentChecked(e.target.checked)}
                    className="mt-0.5 rounded border-amber-400"
                  />
                  <span>
                    I explicitly consent to creating this expiring check-in session. I understand automatic SMS/WhatsApp dispatch is not configured yet and I can revoke it anytime.
                  </span>
                </label>
                <Button type="submit" variant="primary" size="sm" fullWidth disabled={submitting}>
                  <MapPin className="w-4 h-4 mr-1.5" />
                  Create Expiring Check-In Session
                </Button>
              </form>

              <div className="space-y-2 pt-2 border-t border-slate-100">
                {shares.length === 0 ? (
                  <p className="text-xs text-slate-500 py-3">No check-in sessions recorded.</p>
                ) : (
                  shares.map((s) => (
                    <div
                      key={s.id}
                      className="flex items-center justify-between gap-3 p-3 rounded-lg bg-slate-50 border border-slate-200"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#0b1f3a] truncate">{s.shareLabel}</p>
                        <p className="text-xs text-slate-500">
                          Status: <span className="font-semibold">{s.status}</span> · Expires{' '}
                          {new Date(s.expiresAt).toLocaleString('en-IN')}
                        </p>
                      </div>
                      {s.status === 'ACTIVE' && (
                        <button
                          type="button"
                          onClick={() => handleRevokeShare(s.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg cursor-pointer shrink-0"
                        >
                          <StopCircle className="w-3.5 h-3.5" />
                          Revoke
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>
            </>
          )}
        </section>
      </div>

      {/* Lost Passport & Travel Incident Checklist */}
      <section className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2 text-[#0b1f3a]">
          <AlertTriangle className="w-5 h-5 text-amber-600" />
          <h2 className="text-lg font-bold">Lost Passport & Travel Incident Checklist</h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs text-slate-700">
          {[
            'File an official police report (FIR) immediately and keep a copy for embassy replacement.',
            'Contact the nearest Indian Embassy/Consulate or Passport Seva Kendra (or your home country mission).',
            'Freeze affected payment cards via your bank app before booking replacement travel.',
            'Notify your travel insurer with the police report and original itinerary reference numbers.',
          ].map((step, i) => (
            <div key={i} className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 flex gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-[#1d4ed8] shrink-0 mt-0.5" />
              <p className="leading-relaxed">{step}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
