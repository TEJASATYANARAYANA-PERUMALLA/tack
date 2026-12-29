import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Wallet,
  Search,
  Download,
  FileText,
  Printer,
  Share2,
  CalendarPlus,
  WifiOff,
  Wifi,
  CheckCircle2,
  Trash2,
  ShieldCheck,
  Bell,
  PhoneCall,
  RefreshCw,
  FolderOpen,
  Link2,
  X,
  Eye,
  Receipt,
} from 'lucide-react';
import { Button } from '../components/ui/Button';
import { DigitalTicketCard } from '../components/wallet/DigitalTicketCard';
import { BrandLogo3D } from '../components/common/BrandLogo3D';
import {
  walletClient,
  triggerBlobDownload,
  type TicketTheme,
  type WalletBookingItem,
  type WalletSnapshot,
  type NotificationPrefs,
  type CalendarEventLink,
} from '../services/walletClient';
import {
  INDIA_EMERGENCY_INFO,
  getOfflineSyncState,
  listOfflineWalletItems,
  removeOfflineWalletItem,
  saveWalletItemOffline,
  type OfflineWalletRecord,
} from '../utils/offlineWallet';

type WalletTab = 'tickets' | 'documents' | 'shares' | 'reminders' | 'offline';

const THEME_OPTIONS: Array<{ id: TicketTheme; label: string }> = [
  { id: 'auto', label: 'Auto (By Category)' },
  { id: 'yatrasaathi', label: 'YatraSaathi Branded' },
  { id: 'airline', label: 'Airline E-Ticket' },
  { id: 'rail', label: 'IRCTC-Inspired' },
  { id: 'hotel', label: 'Hotel Voucher' },
  { id: 'minimal', label: 'Minimal Card' },
];

export function TravelWalletPage() {
  const [activeTab, setActiveTab] = useState<WalletTab>('tickets');
  const [snapshot, setSnapshot] = useState<WalletSnapshot | null>(null);
  const [offlineRecords, setOfflineRecords] = useState<OfflineWalletRecord[]>([]);
  const [isOnline, setIsOnline] = useState<boolean>(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [tripFilter, setTripFilter] = useState('ALL');
  const [sortBy, setSortBy] = useState<'date' | 'newest' | 'category'>('newest');
  const [theme, setTheme] = useState<TicketTheme>('auto');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [previewItem, setPreviewItem] = useState<WalletBookingItem | null>(null);
  const [calendarModal, setCalendarModal] = useState<{
    booking: WalletBookingItem;
    events: CalendarEventLink[];
  } | null>(null);
  const [notifPrefs, setNotifPrefs] = useState<NotificationPrefs | null>(null);
  const [emailConfigured, setEmailConfigured] = useState(false);

  const loadOffline = useCallback(async () => {
    const rows = await listOfflineWalletItems();
    setOfflineRecords(rows);
  }, []);

  const loadWallet = useCallback(async () => {
    setLoading(true);
    setError(null);
    await loadOffline();
    if (!navigator.onLine) {
      setLoading(false);
      return;
    }
    try {
      const [wallet, prefs] = await Promise.all([
        walletClient.getWallet(),
        walletClient.getNotificationPrefs().catch(() => null),
      ]);
      setSnapshot(wallet);
      if (prefs) {
        setNotifPrefs(prefs.preferences);
        setEmailConfigured(prefs.emailProviderConfigured);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sync Travel Wallet right now.');
    } finally {
      setLoading(false);
    }
  }, [loadOffline]);

  useEffect(() => {
    void loadWallet();
    const onOnline = () => {
      setIsOnline(true);
      void loadWallet();
    };
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [loadWallet]);

  const offlineMap = useMemo(
    () => new Map(offlineRecords.map((r) => [r.id, r])),
    [offlineRecords]
  );

  const categories = useMemo(() => {
    const set = new Set<string>();
    (snapshot?.items ?? []).forEach((i) => set.add(i.type));
    return ['ALL', ...Array.from(set).sort()];
  }, [snapshot]);

  const filteredItems = useMemo(() => {
    const source: WalletBookingItem[] = snapshot?.items ?? [];
    const q = query.trim().toLowerCase();
    return source
      .filter((item) => {
        if (categoryFilter !== 'ALL' && item.type !== categoryFilter) return false;
        if (tripFilter !== 'ALL' && item.tripId !== tripFilter) return false;
        if (!q) return true;
        return (
          item.title.toLowerCase().includes(q) ||
          item.reference.toLowerCase().includes(q) ||
          item.provider.toLowerCase().includes(q) ||
          (item.pnr ?? '').toLowerCase().includes(q) ||
          (item.ticketCode ?? '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (sortBy === 'category') return a.type.localeCompare(b.type);
        if (sortBy === 'date') return (a.travelDate || '').localeCompare(b.travelDate || '');
        return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
      });
  }, [snapshot, query, categoryFilter, tripFilter, sortBy]);

  const handleDownloadPdf = async (
    item: WalletBookingItem,
    kind: 'ticket' | 'receipt' | 'tax_invoice'
  ) => {
    setError(null);
    try {
      const { blob, filename } = await walletClient.fetchBookingDocumentPdf(item.id, { kind, theme });
      triggerBlobDownload(blob, filename);
      if (kind === 'ticket') {
        await saveWalletItemOffline({
          id: item.id,
          reference: item.reference,
          type: item.type,
          title: item.title,
          subtitle: item.subtitle,
          provider: item.provider,
          travelDate: item.travelDate,
          travelDateTime: item.travelDateTime,
          seatsOrRooms: item.seatsOrRooms,
          status: item.status,
          paymentStatus: item.paymentStatus,
          isDemo: item.isDemo,
          ticketCode: item.ticketCode,
          pnr: item.pnr,
          issuerType: item.issuerType,
          cancellationPolicy: item.cancellationPolicy,
          details: item.details,
          updatedAt: item.updatedAt,
          cachedAt: new Date().toISOString(),
          pdfBlob: blob,
          pdfFilename: filename,
        });
        await loadOffline();
        setNotice(`Downloaded ${filename} and saved an offline copy to this device.`);
      } else {
        setNotice(`Downloaded ${filename}.`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to download PDF.');
    }
  };

  const handleCacheOffline = async (item: WalletBookingItem) => {
    setError(null);
    try {
      let pdfBlob: Blob | undefined;
      let pdfFilename: string | undefined;
      if (item.hasTicket) {
        const res = await walletClient.fetchBookingDocumentPdf(item.id, { kind: 'ticket', theme });
        pdfBlob = res.blob;
        pdfFilename = res.filename;
      }
      await saveWalletItemOffline({
        id: item.id,
        reference: item.reference,
        type: item.type,
        title: item.title,
        subtitle: item.subtitle,
        provider: item.provider,
        travelDate: item.travelDate,
        travelDateTime: item.travelDateTime,
        seatsOrRooms: item.seatsOrRooms,
        status: item.status,
        paymentStatus: item.paymentStatus,
        isDemo: item.isDemo,
        ticketCode: item.ticketCode,
        pnr: item.pnr,
        issuerType: item.issuerType,
        cancellationPolicy: item.cancellationPolicy,
        details: item.details,
        updatedAt: item.updatedAt,
        cachedAt: new Date().toISOString(),
        pdfBlob,
        pdfFilename,
      });
      await loadOffline();
      setNotice(`${item.reference} is now available offline on this browser.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not cache document offline.');
    }
  };

  const handleRemoveOffline = async (id: string) => {
    await removeOfflineWalletItem(id);
    await loadOffline();
    setNotice('Removed document from this device’s offline cache.');
  };

  const handleOpenCalendar = async (item: WalletBookingItem) => {
    setError(null);
    try {
      const data = await walletClient.getCalendarLinks(item.id);
      setCalendarModal({ booking: item, events: data.events });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load calendar options.');
    }
  };

  const handleShare = async (item: WalletBookingItem) => {
    setError(null);
    try {
      const created = await walletClient.createShare({
        scope: item.hasTicket ? 'ticket' : 'booking',
        targetIds: [item.id],
        label: `${item.type}: ${item.title}`,
        ttlHours: 72,
      });
      const fullUrl = `${window.location.origin}${created.shareUrl}`;
      try {
        await navigator.clipboard.writeText(fullUrl);
        setNotice(`View-only share link copied (expires ${new Date(created.expiresAt).toLocaleString()}).`);
      } catch {
        setNotice(`View-only share link created: ${fullUrl}`);
      }
      await loadWallet();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create share link.');
    }
  };

  const handleRevokeShare = async (jti: string) => {
    try {
      await walletClient.revokeShare(jti);
      setNotice('Share link revoked immediately.');
      await loadWallet();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to revoke share link.');
    }
  };

  const handleSavePrefs = async (patch: Partial<NotificationPrefs>) => {
    try {
      const res = await walletClient.updateNotificationPrefs(patch);
      setNotifPrefs(res.preferences);
      setNotice('Notification preferences updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save notification preferences.');
    }
  };

  const handleGenerateReminders = async () => {
    try {
      const res = await walletClient.generateReminders();
      setNotice(`Generated ${res.remindersCreated} new travel reminder notification(s).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate reminders.');
    }
  };

  return (
    <div className="bg-[#f7f9fc] min-h-[calc(100vh-4rem)] py-8">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <BrandLogo3D size="md" variant="light" interactive />
            <div>
              <h1 className="text-2xl font-bold text-[#0b1f3a] flex items-center gap-2">
                YatraSaathi AI Travel Wallet
              </h1>
              <p className="text-sm text-slate-600 mt-0.5">
                All tickets, hotel vouchers, payment receipts, tax invoices, offline copies, calendar exports, and secure share links in one place.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg border ${
                isOnline
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-amber-50 border-amber-200 text-amber-900'
              }`}
            >
              {isOnline ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
              {isOnline ? 'Online · Synced' : 'Offline Mode · Cached Only'}
            </span>
            <Button size="sm" variant="outline" onClick={() => void loadWallet()} disabled={loading || !isOnline}>
              <RefreshCw className="w-3.5 h-3.5 mr-1.5" /> Refresh
            </Button>
          </div>
        </div>

        {/* Status Feedback */}
        {!isOnline && (
          <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-xl px-4 py-3 text-sm">
            Internet connection unavailable. Showing only tickets, vouchers, and emergency numbers previously downloaded to this device.
          </div>
        )}
        {notice && (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl px-4 py-3 text-sm flex items-center justify-between gap-3">
            <span className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 shrink-0" />{notice}</span>
            <button type="button" onClick={() => setNotice(null)} aria-label="Dismiss"><X className="w-4 h-4" /></button>
          </div>
        )}
        {error && (
          <div className="bg-rose-50 border border-rose-200 text-rose-900 rounded-xl px-4 py-3 text-sm flex items-center justify-between gap-3">
            <span>{error}</span>
            <button type="button" onClick={() => setError(null)} aria-label="Dismiss"><X className="w-4 h-4" /></button>
          </div>
        )}

        {/* Section Tabs */}
        <div className="flex flex-wrap gap-2 bg-white p-2 rounded-2xl border border-slate-200">
          {[
            { id: 'tickets' as WalletTab, label: `Tickets & Vouchers (${snapshot?.items.length ?? 0})`, icon: Wallet },
            { id: 'documents' as WalletTab, label: `Travel Docs (${snapshot?.travelDocuments.length ?? 0})`, icon: FolderOpen },
            { id: 'shares' as WalletTab, label: `Shared Links (${snapshot?.shares.filter((s) => s.active).length ?? 0})`, icon: Link2 },
            { id: 'reminders' as WalletTab, label: 'Alerts & Reminders', icon: Bell },
            { id: 'offline' as WalletTab, label: `Offline Cache (${offlineRecords.length})`, icon: WifiOff },
          ].map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === id ? 'bg-[#0b1f3a] text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Icon className="w-3.5 h-3.5" /> {label}
            </button>
          ))}
        </div>

        {/* TICKETS & VOUCHERS TAB */}
        {activeTab === 'tickets' && (
          <div className="space-y-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-4 grid grid-cols-1 md:grid-cols-4 gap-3">
              <div className="relative md:col-span-2">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search by booking ref, PNR, provider, or destination..."
                  className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
                />
              </div>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                aria-label="Filter by category"
                className="px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white"
              >
                {categories.map((c) => (
                  <option key={c} value={c}>{c === 'ALL' ? 'All Categories' : c}</option>
                ))}
              </select>
              <select
                value={theme}
                onChange={(e) => setTheme(e.target.value as TicketTheme)}
                aria-label="Ticket design theme"
                className="px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white"
              >
                {THEME_OPTIONS.map((t) => (
                  <option key={t.id} value={t.id}>Theme: {t.label}</option>
                ))}
              </select>
              {snapshot && snapshot.trips.length > 0 && (
                <select
                  value={tripFilter}
                  onChange={(e) => setTripFilter(e.target.value)}
                  aria-label="Filter by trip"
                  className="px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white md:col-span-2"
                >
                  <option value="ALL">All Trips</option>
                  {snapshot.trips.map((tr) => (
                    <option key={tr.id} value={tr.id}>{tr.title} — {tr.destinationName}</option>
                  ))}
                </select>
              )}
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as 'date' | 'newest' | 'category')}
                aria-label="Sort documents"
                className="px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white md:col-span-2"
              >
                <option value="newest">Sort: Recently Updated</option>
                <option value="date">Sort: Travel Date</option>
                <option value="category">Sort: Category</option>
              </select>
            </div>

            {loading ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
                Loading your Travel Wallet...
              </div>
            ) : filteredItems.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-3">
                <Wallet className="w-10 h-10 text-slate-300 mx-auto" />
                <p className="text-base font-bold text-[#0b1f3a]">No travel documents match your filter</p>
                <p className="text-xs text-slate-500">Confirmed tickets, hotel vouchers, and receipts appear here automatically.</p>
                <Link to="/bookings"><Button size="sm" variant="outline">Open My Bookings</Button></Link>
              </div>
            ) : (
              <div className="space-y-4">
                {filteredItems.map((item) => {
                  const offlineState = getOfflineSyncState(offlineMap.get(item.id), item.updatedAt);
                  return (
                    <div key={item.id} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
                      <DigitalTicketCard
                        reference={item.reference}
                        type={item.type}
                        title={item.title}
                        subtitle={item.subtitle}
                        provider={item.provider}
                        travelDate={item.travelDate}
                        travelDateTime={item.travelDateTime}
                        seatsOrRooms={item.seatsOrRooms}
                        status={item.status}
                        paymentStatus={item.paymentStatus}
                        isDemo={item.isDemo}
                        ticketCode={item.ticketCode}
                        pnr={item.pnr}
                        issuerType={item.issuerType}
                        totalAmountInr={item.totalAmountInr}
                        currency={item.currency}
                        theme={theme}
                        details={item.details}
                      />

                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`text-[11px] font-semibold px-2.5 py-1 rounded-md border ${
                            offlineState === 'available-offline'
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                              : offlineState === 'updated'
                              ? 'bg-amber-50 border-amber-200 text-amber-800'
                              : 'bg-slate-50 border-slate-200 text-slate-600'
                          }`}
                        >
                          {offlineState === 'available-offline'
                            ? 'Available Offline'
                            : offlineState === 'updated'
                            ? 'Document Updated'
                            : 'Download Required'}
                        </span>

                        <Button size="sm" variant="outline" onClick={() => setPreviewItem(item)}>
                          <Eye className="w-3.5 h-3.5 mr-1" /> Preview
                        </Button>
                        {item.hasTicket && (
                          <Button size="sm" onClick={() => void handleDownloadPdf(item, 'ticket')}>
                            <Download className="w-3.5 h-3.5 mr-1" /> Ticket / Voucher PDF
                          </Button>
                        )}
                        {item.hasReceipt && (
                          <>
                            <Button size="sm" variant="outline" onClick={() => void handleDownloadPdf(item, 'receipt')}>
                              <Receipt className="w-3.5 h-3.5 mr-1" /> Receipt PDF
                            </Button>
                            <Button size="sm" variant="outline" onClick={() => void handleDownloadPdf(item, 'tax_invoice')}>
                              <FileText className="w-3.5 h-3.5 mr-1" /> Invoice PDF
                            </Button>
                          </>
                        )}
                        <Button size="sm" variant="outline" onClick={() => void handleCacheOffline(item)}>
                          <WifiOff className="w-3.5 h-3.5 mr-1" /> Save Offline
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => void handleOpenCalendar(item)}>
                          <CalendarPlus className="w-3.5 h-3.5 mr-1" /> Calendar
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => void handleShare(item)}>
                          <Share2 className="w-3.5 h-3.5 mr-1" /> Share
                        </Button>
                        <Link to={`/bookings/${item.id}`} className="ml-auto">
                          <Button size="sm" variant="outline">Manage</Button>
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TRAVEL DOCUMENTS TAB */}
        {activeTab === 'documents' && (
          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[#0b1f3a]">Personal Travel Documents</h2>
              <span className="text-xs text-slate-500">
                Storage status:{' '}
                <strong className="text-[#0b1f3a]">
                  {snapshot?.integrations.storageMode === 'ACTIVE'
                    ? 'Encrypted Private Bucket Active'
                    : 'Metadata-only (activate Firebase Storage for binaries)'}
                </strong>
              </span>
            </div>
            {(snapshot?.travelDocuments ?? []).length === 0 ? (
              <p className="text-sm text-slate-500">No personal travel documents added yet. Add document metadata from your Dashboard.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {snapshot!.travelDocuments.map((d) => (
                  <div key={d.id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-sm">
                    <div>
                      <p className="font-semibold text-[#0b1f3a]">{d.title}</p>
                      <p className="text-xs text-slate-500">
                        {d.category} · Trip: {d.tripName} · Ref: {d.reference} · {d.issueDate}
                      </p>
                    </div>
                    <span className="text-xs font-medium text-slate-500">
                      {d.storageAttached ? 'Private File Attached' : 'Metadata Only'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* SHARED LINKS TAB */}
        {activeTab === 'shares' && (
          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
            <h2 className="text-base font-bold text-[#0b1f3a] flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#1d4ed8]" /> Active & Past Share Links
            </h2>
            <p className="text-xs text-slate-600">
              All shared links are view-only, expire automatically, exclude payment secrets, and can be revoked immediately.
            </p>
            {(snapshot?.shares ?? []).length === 0 ? (
              <p className="text-sm text-slate-500">No share links created yet. Click “Share” on any ticket or voucher.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {snapshot!.shares.map((s) => (
                  <div key={s.jti} className="py-3 flex flex-wrap items-center justify-between gap-3 text-sm">
                    <div>
                      <p className="font-semibold text-[#0b1f3a]">{s.label}</p>
                      <p className="text-xs text-slate-500">
                        Scope: {s.scope} ({s.targetCount} item{s.targetCount > 1 ? 's' : ''}) · Expires:{' '}
                        {s.expiresAt ? new Date(s.expiresAt).toLocaleString() : 'N/A'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-[11px] font-semibold px-2 py-0.5 rounded-md border ${
                          s.active
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                            : 'bg-slate-50 border-slate-200 text-slate-500'
                        }`}
                      >
                        {s.revoked ? 'Revoked' : s.expired ? 'Expired' : 'Active'}
                      </span>
                      {s.active && (
                        <Button size="sm" variant="outline" onClick={() => void handleRevokeShare(s.jti)}>
                          Revoke
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* REMINDERS & PREFERENCES TAB */}
        {activeTab === 'reminders' && (
          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-[#0b1f3a]">Smart Travel Notifications</h2>
                <p className="text-xs text-slate-600">
                  In-app alerts are active. Email notifications: {emailConfigured ? 'Configured' : 'Not configured (set EMAIL_PROVIDER_API_KEY in Secrets)'}. Push/SMS not configured.
                </p>
              </div>
              <Button size="sm" onClick={() => void handleGenerateReminders()}>
                <Bell className="w-3.5 h-3.5 mr-1.5" /> Generate Upcoming Reminders
              </Button>
            </div>
            {notifPrefs && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                <label className="flex items-center justify-between rounded-xl border border-slate-200 p-3 cursor-pointer">
                  <span>In-App Notifications</span>
                  <input
                    type="checkbox"
                    checked={notifPrefs.inAppEnabled}
                    onChange={(e) => void handleSavePrefs({ inAppEnabled: e.target.checked })}
                  />
                </label>
                <label className="flex items-center justify-between rounded-xl border border-slate-200 p-3 cursor-pointer">
                  <span>Booking & Ticket Alerts</span>
                  <input
                    type="checkbox"
                    checked={notifPrefs.bookingAlerts}
                    onChange={(e) => void handleSavePrefs({ bookingAlerts: e.target.checked })}
                  />
                </label>
                <label className="flex items-center justify-between rounded-xl border border-slate-200 p-3 cursor-pointer">
                  <span>Weather & Disruption Alerts</span>
                  <input
                    type="checkbox"
                    checked={notifPrefs.weatherAlerts}
                    onChange={(e) => void handleSavePrefs({ weatherAlerts: e.target.checked })}
                  />
                </label>
                <label className="flex items-center justify-between rounded-xl border border-slate-200 p-3 cursor-pointer">
                  <span>Email Confirmations (when configured)</span>
                  <input
                    type="checkbox"
                    checked={notifPrefs.emailEnabled}
                    onChange={(e) => void handleSavePrefs({ emailEnabled: e.target.checked })}
                  />
                </label>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Reminder Timezone</label>
                  <select
                    value={notifPrefs.timezone}
                    onChange={(e) => void handleSavePrefs({ timezone: e.target.value })}
                    className="w-full sm:w-72 px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white"
                  >
                    <option value="Asia/Kolkata">Asia/Kolkata (IST)</option>
                    <option value="UTC">UTC</option>
                    <option value="Asia/Dubai">Asia/Dubai (GST)</option>
                    <option value="Asia/Singapore">Asia/Singapore (SGT)</option>
                    <option value="Europe/London">Europe/London (GMT/BST)</option>
                    <option value="America/New_York">America/New_York (EST/EDT)</option>
                  </select>
                </div>
              </div>
            )}
          </div>
        )}

        {/* OFFLINE CACHE TAB */}
        {activeTab === 'offline' && (
          <div className="space-y-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
              <h2 className="text-base font-bold text-[#0b1f3a]">Downloaded Offline Tickets & Vouchers</h2>
              {offlineRecords.length === 0 ? (
                <p className="text-sm text-slate-500">No items cached offline yet. Click “Save Offline” on any booking to access it without internet.</p>
              ) : (
                <div className="space-y-4">
                  {offlineRecords.map((rec) => (
                    <div key={rec.id} className="space-y-2 border border-slate-200 rounded-2xl p-4">
                      <DigitalTicketCard
                        reference={rec.reference}
                        type={rec.type}
                        title={rec.title}
                        subtitle={rec.subtitle}
                        provider={rec.provider}
                        travelDate={rec.travelDate}
                        travelDateTime={rec.travelDateTime}
                        seatsOrRooms={rec.seatsOrRooms}
                        status={rec.status}
                        paymentStatus={rec.paymentStatus}
                        isDemo={rec.isDemo}
                        ticketCode={rec.ticketCode}
                        pnr={rec.pnr}
                        issuerType={rec.issuerType}
                        theme={theme}
                        details={rec.details}
                      />
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                        <span>Saved offline: {new Date(rec.cachedAt).toLocaleString()}</span>
                        <div className="flex gap-2">
                          {rec.pdfBlob && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => triggerBlobDownload(rec.pdfBlob!, rec.pdfFilename || `YatraSaathi-${rec.reference}.pdf`)}
                            >
                              <Download className="w-3.5 h-3.5 mr-1" /> Open Cached PDF
                            </Button>
                          )}
                          <Button size="sm" variant="outline" onClick={() => void handleRemoveOffline(rec.id)}>
                            <Trash2 className="w-3.5 h-3.5 mr-1" /> Remove
                          </Button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-6">
              <h3 className="text-sm font-bold text-[#0b1f3a] flex items-center gap-2 mb-3">
                <PhoneCall className="w-4 h-4 text-rose-600" /> Offline Emergency Reference (India)
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                {INDIA_EMERGENCY_INFO.map((e) => (
                  <div key={e.number} className="rounded-xl bg-slate-50 border border-slate-100 p-3">
                    <p className="text-slate-500">{e.label}</p>
                    <p className="font-mono font-bold text-base text-[#0b1f3a] mt-0.5">{e.number}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Preview & Print Modal */}
      {previewItem && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#0b1f3a]">Digital Document Preview</h2>
              <button type="button" onClick={() => setPreviewItem(null)} aria-label="Close preview">
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>
            <DigitalTicketCard
              reference={previewItem.reference}
              type={previewItem.type}
              title={previewItem.title}
              subtitle={previewItem.subtitle}
              provider={previewItem.provider}
              travelDate={previewItem.travelDate}
              travelDateTime={previewItem.travelDateTime}
              seatsOrRooms={previewItem.seatsOrRooms}
              status={previewItem.status}
              paymentStatus={previewItem.paymentStatus}
              isDemo={previewItem.isDemo}
              ticketCode={previewItem.ticketCode}
              pnr={previewItem.pnr}
              issuerType={previewItem.issuerType}
              totalAmountInr={previewItem.totalAmountInr}
              currency={previewItem.currency}
              theme={theme}
              details={previewItem.details}
            />
            <div className="flex flex-wrap justify-end gap-2">
              <Button size="sm" variant="outline" onClick={() => window.print()}>
                <Printer className="w-3.5 h-3.5 mr-1" /> Print
              </Button>
              {previewItem.hasTicket && (
                <Button size="sm" onClick={() => void handleDownloadPdf(previewItem, 'ticket')}>
                  <Download className="w-3.5 h-3.5 mr-1" /> Download PDF
                </Button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Calendar Export Modal */}
      {calendarModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#0b1f3a]">Add to Calendar</h2>
              <button type="button" onClick={() => setCalendarModal(null)} aria-label="Close calendar modal">
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>
            <p className="text-xs text-slate-600">
              Export standard `.ics` for Apple Calendar / Outlook or add directly to Google Calendar. Deterministic UIDs prevent duplicate events.
            </p>
            <div className="space-y-2">
              {calendarModal.events.map((ev) => (
                <div key={ev.uid} className="rounded-xl border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <p className="font-bold text-[#0b1f3a]">{ev.title}</p>
                    <p className="text-slate-500">{new Date(ev.startsAt).toLocaleString()}</p>
                  </div>
                  <a
                    href={ev.googleCalendarUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center px-3 py-1.5 rounded-lg bg-[#1d4ed8] text-white font-semibold hover:bg-blue-700"
                  >
                    Google Calendar
                  </a>
                </div>
              ))}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                size="sm"
                onClick={() => void walletClient.downloadBookingIcs(calendarModal.booking.id, calendarModal.booking.reference)}
              >
                <Download className="w-3.5 h-3.5 mr-1" /> Download .ICS File
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
