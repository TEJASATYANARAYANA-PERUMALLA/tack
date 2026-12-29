import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Ticket,
  Download,
  Share2,
  Eye,
  RefreshCw,
  FileText,
  XCircle,
  RotateCcw,
  LifeBuoy,
  CreditCard,
  Wallet,
  CalendarPlus,
} from 'lucide-react';
import { Button } from '../components/ui/Button';
import { apiClient } from '../services/apiClient';
import { walletClient } from '../services/walletClient';
import { formatINR } from '../utils/calculations';

type BookingsTab = 'all' | 'upcoming' | 'confirmed' | 'pending' | 'cancelled' | 'completed' | 'refunds';

const TABS: Array<{ id: BookingsTab; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'confirmed', label: 'Confirmed' },
  { id: 'pending', label: 'Pending' },
  { id: 'cancelled', label: 'Cancelled' },
  { id: 'completed', label: 'Completed' },
  { id: 'refunds', label: 'Refunds' },
];

type BookingItem = {
  id: string;
  reference: string;
  type: string;
  title: string;
  subtitle: string;
  travelDate: string;
  travelDateTime: string;
  travelers: number;
  provider: string;
  totalAmountInr: number;
  status: string;
  uiStatus: 'Confirmed' | 'Pending' | 'Cancelled' | 'Refunded';
  paymentStatus: string;
  ticketStatus: string;
  providerPaymentFlow: string;
  isDemo: boolean;
  hasTicket: boolean;
  ticketCode: string | null;
  ticketIssuerType: string | null;
  hasReceipt: boolean;
  refundCount: number;
  refundedAmountInr: number;
  createdAt: string;
};

function badgeClasses(status: string): string {
  if (['CONFIRMED', 'TICKET_ISSUED', 'TICKET_PENDING'].includes(status)) return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  if (['CANCELLED', 'BOOKING_FAILED', 'FAILED'].includes(status)) return 'bg-rose-50 text-rose-700 border-rose-200';
  if (['REFUNDED', 'REFUND_PENDING'].includes(status)) return 'bg-purple-50 text-purple-700 border-purple-200';
  return 'bg-amber-50 text-amber-800 border-amber-200';
}

export function MyBookingsPage() {
  const [tab, setTab] = useState<BookingsTab>('all');
  const [bookings, setBookings] = useState<BookingItem[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadBookings = useCallback(async (selectedTab: BookingsTab) => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.getMyBookings(selectedTab);
      setBookings(res.bookings);
      setCounts(res.counts);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load bookings.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBookings(tab);
  }, [tab, loadBookings]);

  const handleDownloadTicket = async (id: string) => {
    try {
      const { downloadUrl } = await apiClient.getTicketDownloadUrl(id);
      const a = document.createElement('a');
      a.href = downloadUrl;
      a.rel = 'noopener noreferrer';
      a.click();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ticket PDF is not available yet.');
    }
  };

  const handleDownloadReceipt = async (id: string) => {
    try {
      const { downloadUrl } = await apiClient.getReceiptDownloadUrl(id);
      const a = document.createElement('a');
      a.href = downloadUrl;
      a.rel = 'noopener noreferrer';
      a.click();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Receipt PDF is not available yet.');
    }
  };

  const handleShare = async (b: BookingItem) => {
    try {
      const created = await walletClient.createShare({
        scope: b.hasTicket ? 'ticket' : 'booking',
        targetIds: [b.id],
        label: `${b.type}: ${b.title}`,
        ttlHours: 72,
      });
      const shareUrl = `${window.location.origin}${created.shareUrl}`;
      try {
        await navigator.clipboard.writeText(shareUrl);
        setMessage(`Secure view-only share link copied (expires ${new Date(created.expiresAt).toLocaleString()}).`);
      } catch {
        setMessage(`Share URL: ${shareUrl}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create share link.');
    }
  };

  const handleDownloadIcs = async (b: BookingItem) => {
    try {
      await walletClient.downloadBookingIcs(b.id, b.reference);
      setMessage(`Calendar file (.ics) downloaded for ${b.reference}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to export calendar file.');
    }
  };

  return (
    <div className="bg-[#f7f9fc] min-h-[calc(100vh-4rem)] py-8">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-[#0b1f3a] flex items-center gap-2">
              <Ticket className="w-6 h-6 text-[#1d4ed8]" /> My Bookings & E-Tickets
            </h1>
            <p className="text-sm text-slate-600 mt-0.5">
              Track verified reservations, payment receipts, downloadable PDF tickets, cancellations, and refunds.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link to="/wallet">
              <Button size="sm">
                <Wallet className="w-3.5 h-3.5 mr-1.5" /> Travel Wallet
              </Button>
            </Link>
            <Button size="sm" variant="outline" onClick={() => void loadBookings(tab)} disabled={loading}>
              <RefreshCw className="w-3.5 h-3.5 mr-1.5" /> Refresh
            </Button>
          </div>
        </div>

        {/* 7 Status Tabs */}
        <div className="flex flex-wrap gap-2 bg-white p-2 rounded-2xl border border-slate-200">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                tab === t.id
                  ? 'bg-[#0b1f3a] text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {t.label}{' '}
              <span className={tab === t.id ? 'text-blue-200 ml-1' : 'text-slate-400 ml-1'}>
                {counts[t.id] ?? 0}
              </span>
            </button>
          ))}
        </div>

        {message && (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl px-4 py-3 text-sm">
            {message}
          </div>
        )}
        {error && (
          <div className="bg-rose-50 border border-rose-200 text-rose-900 rounded-xl px-4 py-3 text-sm">
            {error}
          </div>
        )}

        {loading ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-sm text-slate-500">
            Loading your bookings from the server...
          </div>
        ) : bookings.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-3">
            <Ticket className="w-10 h-10 text-slate-300 mx-auto" />
            <h2 className="text-lg font-bold text-[#0b1f3a]">No bookings in this tab</h2>
            <p className="text-sm text-slate-500">
              Start a flight, hotel, train, bus, ferry, car rental, taxi, or activity search to create a booking draft.
            </p>
            <div className="flex flex-wrap justify-center gap-2 pt-2">
              <Link to="/flights"><Button size="sm" variant="outline">Search Flights</Button></Link>
              <Link to="/hotels"><Button size="sm" variant="outline">Search Hotels</Button></Link>
              <Link to="/transport"><Button size="sm" variant="outline">Explore Transport</Button></Link>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {bookings.map((b) => (
              <div key={b.id} className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col gap-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold uppercase tracking-wide text-[#1d4ed8]">{b.type}</span>
                      <span className="text-xs font-mono text-slate-500">{b.reference}</span>
                      <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-md border ${badgeClasses(b.status)}`}>
                        {b.status}
                      </span>
                      <span className="text-[11px] text-slate-500 font-medium">
                        Payment: {b.paymentStatus}
                      </span>
                    </div>
                    <h3 className="text-lg font-bold text-[#0b1f3a]">{b.title}</h3>
                    <p className="text-xs text-slate-600">
                      {b.provider} · Travel: {b.travelDateTime || b.travelDate} · {b.travelers} traveler{b.travelers > 1 ? 's' : ''}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-lg font-bold font-mono tabular-nums text-[#0b1f3a]">
                      {formatINR(b.totalAmountInr)}
                    </p>
                    {b.refundedAmountInr > 0 && (
                      <p className="text-xs text-purple-700 font-medium">
                        Refunded: {formatINR(b.refundedAmountInr)}
                      </p>
                    )}
                    {b.hasTicket && (
                      <p className="text-[11px] text-emerald-700 font-medium mt-0.5">
                        {b.ticketIssuerType === 'OFFICIAL_PROVIDER' ? 'Official Provider Ticket' : 'YatraSaathi Summary'}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100">
                  <Link to={`/bookings/${b.id}`}>
                    <Button size="sm" variant="outline">
                      <Eye className="w-3.5 h-3.5 mr-1.5" /> View Details
                    </Button>
                  </Link>
                  {['DRAFT', 'AWAITING_PAYMENT', 'PAYMENT_PENDING', 'AWAITING_USER_CONFIRMATION'].includes(b.status) && (
                    <Link to={`/checkout/${b.id}`}>
                      <Button size="sm">
                        <CreditCard className="w-3.5 h-3.5 mr-1.5" /> Checkout
                      </Button>
                    </Link>
                  )}
                  {b.hasTicket && (
                    <Button size="sm" variant="outline" onClick={() => void handleDownloadTicket(b.id)}>
                      <Download className="w-3.5 h-3.5 mr-1.5" /> Ticket / Voucher PDF
                    </Button>
                  )}
                  {b.hasReceipt && (
                    <Button size="sm" variant="outline" onClick={() => void handleDownloadReceipt(b.id)}>
                      <FileText className="w-3.5 h-3.5 mr-1.5" /> Receipt PDF
                    </Button>
                  )}
                  <Button size="sm" variant="outline" onClick={() => void handleDownloadIcs(b)}>
                    <CalendarPlus className="w-3.5 h-3.5 mr-1.5" /> Calendar
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => void handleShare(b)}>
                    <Share2 className="w-3.5 h-3.5 mr-1.5" /> Share
                  </Button>
                  {!['CANCELLED', 'REFUNDED', 'CANCELLATION_PENDING'].includes(b.status) && (
                    <Link to={`/bookings/${b.id}?action=cancel`}>
                      <Button size="sm" variant="outline">
                        <XCircle className="w-3.5 h-3.5 mr-1.5" /> Cancel
                      </Button>
                    </Link>
                  )}
                  {b.paymentStatus === 'CAPTURED' && b.refundCount === 0 && (
                    <Link to={`/bookings/${b.id}?action=cancel`}>
                      <Button size="sm" variant="outline">
                        <RotateCcw className="w-3.5 h-3.5 mr-1.5" /> Request Refund
                      </Button>
                    </Link>
                  )}
                  <Link to="/help" className="ml-auto">
                    <Button size="sm" variant="outline">
                      <LifeBuoy className="w-3.5 h-3.5 mr-1.5" /> Support
                    </Button>
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
