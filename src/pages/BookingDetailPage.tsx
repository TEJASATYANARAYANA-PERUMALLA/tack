import { useEffect, useState, useCallback, type FormEvent } from 'react';
import { useParams, Link, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Download,
  FileText,
  ShieldCheck,
  Clock,
  AlertTriangle,
  XCircle,
  CheckCircle2,
  ExternalLink,
  CreditCard,
  CalendarPlus,
  Share2,
  Printer,
  Wallet,
  Send,
  Sparkles,
  WifiOff,
} from 'lucide-react';
import { Button } from '../components/ui/Button';
import { DigitalTicketCard } from '../components/wallet/DigitalTicketCard';
import { TicketVersionHistoryPanel } from '../components/wallet/TicketVersionHistoryPanel';
import { apiClient } from '../services/apiClient';
import { walletClient, triggerBlobDownload, type TicketTheme } from '../services/walletClient';
import { saveWalletItemOffline } from '../utils/offlineWallet';
import { formatINR } from '../utils/calculations';

export function BookingDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const [detail, setDetail] = useState<Record<string, unknown> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [showCancel, setShowCancel] = useState(searchParams.get('action') === 'cancel');
  const [cancelReason, setCancelReason] = useState('');
  const [submittingCancel, setSubmittingCancel] = useState(false);
  const [theme, setTheme] = useState<TicketTheme>('auto');

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.getBookingFullDetails(id);
      setDetail(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load booking details.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleDownloadTicket = async () => {
    if (!id) return;
    try {
      const { blob, filename } = await walletClient.fetchBookingDocumentPdf(id, { kind: 'ticket', theme });
      triggerBlobDownload(blob, filename);
      setNotice(`Downloaded ${filename}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ticket PDF is not issued yet.');
    }
  };

  const handleDownloadReceipt = async (kind: 'receipt' | 'tax_invoice' = 'receipt') => {
    if (!id) return;
    try {
      const { blob, filename } = await walletClient.fetchBookingDocumentPdf(id, { kind });
      triggerBlobDownload(blob, filename);
      setNotice(`Downloaded ${filename}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Receipt PDF not available yet.');
    }
  };

  const handleManualGenerate = async () => {
    if (!id) return;
    setError(null);
    try {
      const res = await walletClient.generateDocument(id);
      setNotice(
        res.alreadyIssued
          ? `Document ${res.ticketCode} is already issued and saved in Travel Wallet.`
          : `Document ${res.ticketCode} generated and saved to Travel Wallet.`
      );
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cannot generate document before verified confirmation.');
    }
  };

  const handleResendConfirmation = async () => {
    if (!id) return;
    setError(null);
    try {
      const res = await walletClient.resendConfirmation(id);
      setNotice(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to resend confirmation.');
    }
  };

  const handleExportIcs = async () => {
    if (!id || !detail) return;
    const b = detail['booking'] as Record<string, unknown>;
    try {
      await walletClient.downloadBookingIcs(id, String(b['reference'] ?? id));
      setNotice('Calendar file (.ics) downloaded.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to export calendar file.');
    }
  };

  const handleCreateShare = async () => {
    if (!id || !detail) return;
    const b = detail['booking'] as Record<string, unknown>;
    try {
      const created = await walletClient.createShare({
        scope: 'booking',
        targetIds: [id],
        label: `${String(b['type'])}: ${String(b['title'])}`,
        ttlHours: 72,
      });
      const fullUrl = `${window.location.origin}${created.shareUrl}`;
      try {
        await navigator.clipboard.writeText(fullUrl);
        setNotice(`View-only share link copied (expires ${new Date(created.expiresAt).toLocaleString()}).`);
      } catch {
        setNotice(`Share URL: ${fullUrl}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create share link.');
    }
  };

  const handleSaveOffline = async () => {
    if (!id || !detail) return;
    const b = detail['booking'] as Record<string, unknown>;
    const tks = (detail['tickets'] as Array<Record<string, unknown>>) ?? [];
    const issued = tks.find((t) => t['status'] === 'ISSUED');
    try {
      await saveWalletItemOffline({
        id: String(b['id']),
        reference: String(b['reference']),
        type: String(b['type']),
        title: String(b['title']),
        subtitle: String(b['subtitle'] ?? ''),
        provider: String(b['provider'] ?? ''),
        travelDate: String(b['travelDate'] ?? ''),
        travelDateTime: String(b['travelDateTime'] ?? b['travelDate'] ?? ''),
        seatsOrRooms: String(b['seatsOrRooms'] ?? ''),
        status: String(b['status']),
        paymentStatus: String(b['paymentStatus']),
        isDemo: Boolean(b['isDemo']),
        ticketCode: issued ? String(issued['ticketCode']) : null,
        pnr: issued?.['pnr'] ? String(issued['pnr']) : null,
        issuerType: issued?.['issuerType'] ? String(issued['issuerType']) : null,
        cancellationPolicy: String(b['cancellationPolicy'] ?? ''),
        details: (b['details'] as Record<string, string>) ?? {},
        updatedAt: String(b['updatedAt'] ?? new Date().toISOString()),
        cachedAt: new Date().toISOString(),
      });
      setNotice('Saved to this device for offline viewing in Travel Wallet.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save offline.');
    }
  };

  const handleCancelSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!id || cancelReason.trim().length < 3) return;
    setSubmittingCancel(true);
    setError(null);
    try {
      const res = await apiClient.submitCancellationRequest(id, cancelReason.trim());
      setNotice(`Cancellation request submitted (stage: ${res.stage}). Estimated refundable amount: ${formatINR(res.refundableAmountInr)}.`);
      setShowCancel(false);
      setCancelReason('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit cancellation request.');
    } finally {
      setSubmittingCancel(false);
    }
  };

  if (loading) {
    return <div className="max-w-5xl mx-auto px-4 py-16 text-center text-sm text-slate-500">Loading booking details...</div>;
  }

  if (!detail) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-3">
        <AlertTriangle className="w-10 h-10 text-rose-500 mx-auto" />
        <p className="text-sm text-slate-700">{error ?? 'Booking not found.'}</p>
        <Link to="/bookings" className="text-sm font-semibold text-[#1d4ed8] hover:underline">Back to My Bookings</Link>
      </div>
    );
  }

  const booking = detail['booking'] as Record<string, unknown>;
  const history = (detail['history'] as Array<Record<string, unknown>>) ?? [];
  const payments = (detail['payments'] as Array<Record<string, unknown>>) ?? [];
  const refunds = (detail['refunds'] as Array<Record<string, unknown>>) ?? [];
  const providerBookings = (detail['providerBookings'] as Array<Record<string, unknown>>) ?? [];
  const tickets = (detail['tickets'] as Array<Record<string, unknown>>) ?? [];
  const passengers = (detail['passengers'] as Array<Record<string, unknown>>) ?? [];
  const guests = (detail['guests'] as Array<Record<string, unknown>>) ?? [];
  const cancellationRequests = (detail['cancellationRequests'] as Array<Record<string, unknown>>) ?? [];

  const issuedTicket = tickets.find((t) => t['status'] === 'ISSUED');

  return (
    <div className="bg-[#f7f9fc] min-h-[calc(100vh-4rem)] py-8">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <Link to="/bookings" className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#1d4ed8]">
              <ArrowLeft className="w-3.5 h-3.5" /> Back to My Bookings
            </Link>
            <h1 className="text-2xl font-bold text-[#0b1f3a] mt-1">{String(booking['title'])}</h1>
            <p className="text-xs font-mono text-slate-500">
              {String(booking['reference'])} · {String(booking['type'])} · Status: {String(booking['status'])} · Payment: {String(booking['paymentStatus'])}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <select
              value={theme}
              onChange={(e) => setTheme(e.target.value as TicketTheme)}
              aria-label="Ticket PDF theme"
              className="text-xs px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
            >
              <option value="auto">Theme: Auto</option>
              <option value="yatrasaathi">YatraSaathi</option>
              <option value="airline">Airline</option>
              <option value="rail">IRCTC-Style</option>
              <option value="hotel">Hotel</option>
              <option value="minimal">Minimal</option>
            </select>
            {['DRAFT', 'AWAITING_PAYMENT', 'PAYMENT_PENDING'].includes(String(booking['status'])) && (
              <Link to={`/checkout/${String(booking['id'])}`}>
                <Button size="sm"><CreditCard className="w-3.5 h-3.5 mr-1.5" /> Go to Checkout</Button>
              </Link>
            )}
            {issuedTicket ? (
              <Button size="sm" variant="outline" onClick={() => void handleDownloadTicket()}>
                <Download className="w-3.5 h-3.5 mr-1.5" /> Ticket / Voucher PDF
              </Button>
            ) : (
              <Button size="sm" variant="outline" onClick={() => void handleManualGenerate()}>
                <Sparkles className="w-3.5 h-3.5 mr-1.5" /> Generate Ticket
              </Button>
            )}
            {payments.length > 0 && (
              <>
                <Button size="sm" variant="outline" onClick={() => void handleDownloadReceipt('receipt')}>
                  <FileText className="w-3.5 h-3.5 mr-1.5" /> Receipt PDF
                </Button>
                <Button size="sm" variant="outline" onClick={() => void handleDownloadReceipt('tax_invoice')}>
                  <FileText className="w-3.5 h-3.5 mr-1.5" /> Invoice PDF
                </Button>
              </>
            )}
            <Button size="sm" variant="outline" onClick={() => void handleSaveOffline()}>
              <WifiOff className="w-3.5 h-3.5 mr-1.5" /> Save Offline
            </Button>
            <Button size="sm" variant="outline" onClick={() => void handleExportIcs()}>
              <CalendarPlus className="w-3.5 h-3.5 mr-1.5" /> .ICS
            </Button>
            <Button size="sm" variant="outline" onClick={() => void handleCreateShare()}>
              <Share2 className="w-3.5 h-3.5 mr-1.5" /> Share
            </Button>
            <Button size="sm" variant="outline" onClick={() => void handleResendConfirmation()}>
              <Send className="w-3.5 h-3.5 mr-1.5" /> Resend
            </Button>
            <Button size="sm" variant="outline" onClick={() => window.print()}>
              <Printer className="w-3.5 h-3.5 mr-1.5" /> Print
            </Button>
            <Link to="/wallet">
              <Button size="sm" variant="outline">
                <Wallet className="w-3.5 h-3.5 mr-1.5" /> Wallet
              </Button>
            </Link>
            {!['CANCELLED', 'REFUNDED', 'CANCELLATION_PENDING'].includes(String(booking['status'])) && (
              <Button size="sm" variant="outline" onClick={() => setShowCancel((v) => !v)}>
                <XCircle className="w-3.5 h-3.5 mr-1.5" /> Cancel / Refund
              </Button>
            )}
          </div>
        </div>

        {error && <div className="bg-rose-50 border border-rose-200 text-rose-900 rounded-xl p-4 text-sm">{error}</div>}
        {notice && <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl p-4 text-sm flex items-center gap-2"><CheckCircle2 className="w-4 h-4" />{notice}</div>}

        {showCancel && (
          <form onSubmit={handleCancelSubmit} className="bg-white rounded-2xl border border-amber-300 p-6 space-y-3">
            <h2 className="text-base font-bold text-[#0b1f3a]">Request Cancellation / Refund</h2>
            <p className="text-xs text-slate-600">
              For confirmed bookings, YatraSaathi AI verifies cancellation with the authorized provider BEFORE initiating any refund through Razorpay.
            </p>
            <textarea
              required
              minLength={3}
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              rows={3}
              placeholder="Explain why you would like to cancel this booking..."
              className="w-full rounded-lg border border-slate-300 p-3 text-sm"
            />
            <div className="flex gap-2">
              <Button type="submit" size="sm" disabled={submittingCancel}>
                {submittingCancel ? 'Submitting...' : 'Submit Cancellation Request'}
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={() => setShowCancel(false)}>Close</Button>
            </div>
          </form>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            <DigitalTicketCard
              reference={String(booking['reference'])}
              type={String(booking['type'])}
              title={String(booking['title'])}
              subtitle={String(booking['subtitle'] ?? '')}
              provider={String(booking['provider'] ?? '')}
              travelDate={String(booking['travelDate'] ?? '')}
              travelDateTime={String(booking['travelDateTime'] ?? booking['travelDate'] ?? '')}
              seatsOrRooms={String(booking['seatsOrRooms'] ?? '')}
              status={String(booking['status'])}
              paymentStatus={String(booking['paymentStatus'])}
              isDemo={Boolean(booking['isDemo'])}
              ticketCode={issuedTicket ? String(issuedTicket['ticketCode']) : null}
              pnr={issuedTicket?.['pnr'] ? String(issuedTicket['pnr']) : null}
              issuerType={issuedTicket?.['issuerType'] ? String(issuedTicket['issuerType']) : null}
              totalAmountInr={Number(booking['totalAmountInr'] ?? 0)}
              currency={String(booking['currency'] ?? 'INR')}
              theme={theme}
              details={(booking['details'] as Record<string, string>) ?? {}}
            />
            {/* Ticket / Provider Confirmation Card */}
            <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
              <h2 className="text-base font-bold text-[#0b1f3a] flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#1d4ed8]" /> Provider & Ticket Status
              </h2>
              {issuedTicket ? (
                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 text-xs space-y-1.5 text-emerald-900">
                  <p className="font-bold">
                    {issuedTicket['issuerType'] === 'OFFICIAL_PROVIDER'
                      ? 'Official Provider-Issued Ticket / Voucher'
                      : 'YatraSaathi AI Booking Summary (check disclaimer inside PDF)'}
                  </p>
                  <p className="font-mono">Code: {String(issuedTicket['ticketCode'])} · PNR: {String(issuedTicket['pnr'] ?? 'Pending')}</p>
                  <Link
                    to={`/tickets/verify/${encodeURIComponent(String(issuedTicket['ticketCode']))}`}
                    className="inline-flex items-center gap-1 text-[#1d4ed8] font-semibold hover:underline"
                  >
                    Open Public Verification Page <ExternalLink className="w-3 h-3" />
                  </Link>
                </div>
              ) : (
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-xs text-slate-600">
                  Ticket / voucher has not been issued yet. Tickets are generated strictly after verified upstream provider confirmation.
                </div>
              )}

              {providerBookings.map((pb) => (
                <div key={String(pb['id'])} className="text-xs border-t border-slate-100 pt-3 flex flex-wrap justify-between gap-2">
                  <div>
                    <span className="font-semibold text-[#0b1f3a]">{String(pb['providerCode'])}</span> · Status:{' '}
                    <span className="font-mono">{String(pb['providerStatus'])}</span>
                    {pb['errorMessage'] ? <p className="text-rose-700 mt-0.5">{String(pb['errorMessage'])}</p> : null}
                  </div>
                  <span className="font-mono text-slate-500">PNR: {String(pb['providerPnr'] ?? 'Not assigned')}</span>
                </div>
              ))}
            </div>

            {/* Ticket Version History & Reissuance Tracking */}
            <TicketVersionHistoryPanel
              bookingId={String(booking['id'])}
              bookingReference={String(booking['reference'])}
              bookingStatus={String(booking['status'])}
              currentSeatsOrRooms={String(booking['seatsOrRooms'] ?? '')}
              currentTravelDateTime={String(booking['travelDateTime'] ?? booking['travelDate'] ?? '')}
              theme={theme}
              onReissued={load}
            />

            {/* Passengers / Guests */}
            {(passengers.length > 0 || guests.length > 0) && (
              <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
                <h2 className="text-base font-bold text-[#0b1f3a]">
                  {guests.length > 0 ? 'Guests & Rooms' : 'Passengers'}
                </h2>
                <div className="divide-y divide-slate-100 text-xs">
                  {passengers.map((p) => (
                    <div key={String(p['id'])} className="py-2 flex justify-between">
                      <span className="font-semibold text-[#0b1f3a]">{String(p['fullName'])} ({String(p['passengerType'])})</span>
                      <span className="text-slate-500">{String(p['assignedSeatOrBerth'] || p['seatPreference'] || 'Seat pending')}</span>
                    </div>
                  ))}
                  {guests.map((g) => (
                    <div key={String(g['id'])} className="py-2 flex justify-between">
                      <span className="font-semibold text-[#0b1f3a]">{String(g['fullName'])} ({String(g['guestType'])})</span>
                      <span className="text-slate-500">{String(g['roomNumberLabel'])}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Booking Timeline */}
            <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
              <h2 className="text-base font-bold text-[#0b1f3a] flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#1d4ed8]" /> Status Timeline
              </h2>
              <div className="space-y-3">
                {history.length === 0 ? (
                  <p className="text-xs text-slate-500">No state transitions recorded yet.</p>
                ) : (
                  history.map((h) => (
                    <div key={String(h['id'])} className="border-l-2 border-[#1d4ed8] pl-3 py-0.5 text-xs">
                      <p className="font-bold text-[#0b1f3a]">
                        {String(h['fromStatus'])} → {String(h['toStatus'])}{' '}
                        <span className="font-normal text-slate-400">({String(h['source'])})</span>
                      </p>
                      <p className="text-slate-600">{String(h['reason'])}</p>
                      <p className="text-[11px] text-slate-400">{new Date(String(h['createdAt'])).toLocaleString()}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Right: Financial Summary, Refunds & Cancellations */}
          <div className="space-y-6">
            <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-2.5 text-sm">
              <h2 className="text-base font-bold text-[#0b1f3a] mb-2">Fare Summary</h2>
              <div className="flex justify-between text-slate-600"><span>Base Fare</span><span className="font-mono">{formatINR(Number(booking['baseAmountInr']))}</span></div>
              <div className="flex justify-between text-slate-600"><span>Taxes & GST</span><span className="font-mono">{formatINR(Number(booking['taxAmountInr']))}</span></div>
              <div className="flex justify-between text-slate-600"><span>Service Fee</span><span className="font-mono">{formatINR(Number(booking['serviceFeeInr']))}</span></div>
              {Number(booking['discountAmountInr']) > 0 && (
                <div className="flex justify-between text-emerald-700"><span>Discount</span><span className="font-mono">- {formatINR(Number(booking['discountAmountInr']))}</span></div>
              )}
              <div className="flex justify-between font-bold text-[#0b1f3a] pt-2 border-t border-slate-200">
                <span>Total</span><span className="font-mono">{formatINR(Number(booking['totalAmountInr']))}</span>
              </div>
            </div>

            {payments.length > 0 && (
              <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3 text-xs">
                <h2 className="text-sm font-bold text-[#0b1f3a]">Payments</h2>
                {payments.map((p) => (
                  <div key={String(p['id'])} className="border-t border-slate-100 pt-2 space-y-0.5">
                    <p className="font-mono font-semibold">{String(p['paymentReference'] ?? p['providerOrderId'])}</p>
                    <p>Status: <span className="font-semibold">{String(p['status'])}</span> · {formatINR(Number(p['amountInr']))}</p>
                    <p className="text-slate-500">{String(p['method'])}</p>
                  </div>
                ))}
              </div>
            )}

            {(cancellationRequests.length > 0 || refunds.length > 0) && (
              <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3 text-xs">
                <h2 className="text-sm font-bold text-[#0b1f3a]">Cancellations & Refunds</h2>
                {cancellationRequests.map((c) => (
                  <div key={String(c['id'])} className="border-t border-slate-100 pt-2">
                    <p className="font-semibold text-[#0b1f3a]">Stage: {String(c['stage'])}</p>
                    <p className="text-slate-600">{String(c['reason'])}</p>
                    <p className="text-slate-500">Refundable: {formatINR(Number(c['refundableAmountInr']))}</p>
                  </div>
                ))}
                {refunds.map((r) => (
                  <div key={String(r['id'])} className="border-t border-slate-100 pt-2">
                    <p className="font-mono font-semibold">{String(r['refundReference'] ?? r['providerRefundId'])}</p>
                    <p>{String(r['refundType'])} · {String(r['status'])} · {formatINR(Number(r['amountInr']))}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
