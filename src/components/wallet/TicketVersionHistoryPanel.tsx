import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  History,
  RefreshCw,
  Download,
  ExternalLink,
  AlertTriangle,
  CheckCircle2,
  GitBranch,
  ArrowRight,
  X,
  Maximize2,
  ShieldCheck,
  Clock,
} from 'lucide-react';
import { Button } from '../ui/Button';
import {
  walletClient,
  triggerBlobDownload,
  type TicketTheme,
  type TicketVersionRecord,
} from '../../services/walletClient';

interface TicketVersionHistoryPanelProps {
  bookingId: string;
  bookingReference: string;
  bookingStatus: string;
  currentSeatsOrRooms: string;
  currentTravelDateTime: string;
  theme: TicketTheme;
  onReissued: () => Promise<void> | void;
}

function makeIdempotencyKey(): string {
  return `reissue-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function TicketVersionHistoryPanel({
  bookingId,
  bookingReference,
  bookingStatus,
  currentSeatsOrRooms,
  currentTravelDateTime,
  theme,
  onReissued,
}: TicketVersionHistoryPanelProps) {
  const [versions, setVersions] = useState<TicketVersionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [downloadingCode, setDownloadingCode] = useState<string | null>(null);

  const [showReissue, setShowReissue] = useState(false);
  const [showAuditModal, setShowAuditModal] = useState(false);
  const [reason, setReason] = useState('');
  const [seatsOrRooms, setSeatsOrRooms] = useState(currentSeatsOrRooms);
  const [travelDateTime, setTravelDateTime] = useState(currentTravelDateTime);
  const [idemKey, setIdemKey] = useState(makeIdempotencyKey);
  const [submitting, setSubmitting] = useState(false);

  const canReissue = ['CONFIRMED', 'TICKET_PENDING', 'TICKET_ISSUED'].includes(bookingStatus);
  const activeVersion = versions.find((v) => v.isCurrent) ?? null;
  const supersededCount = versions.filter((v) => v.isSuperseded).length;

  useEffect(() => {
    if (!showAuditModal) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setShowAuditModal(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [showAuditModal]);

  const loadVersions = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await walletClient.getTicketVersions(bookingId);
      setVersions(res.versions);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load ticket version history.');
    } finally {
      setLoading(false);
    }
  }, [bookingId]);

  useEffect(() => {
    void loadVersions();
  }, [loadVersions]);

  const openReissueForm = () => {
    setSeatsOrRooms(currentSeatsOrRooms);
    setTravelDateTime(currentTravelDateTime);
    setReason('');
    setIdemKey(makeIdempotencyKey());
    setError(null);
    setNotice(null);
    setShowReissue(true);
  };

  const handleDownloadVersion = async (ticketCode: string) => {
    setDownloadingCode(ticketCode);
    setError(null);
    try {
      const { blob, filename } = await walletClient.fetchBookingDocumentPdf(bookingId, {
        kind: 'ticket',
        theme,
        ticketCode,
      });
      triggerBlobDownload(blob, filename);
      setNotice(`Downloaded version ${ticketCode}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to download this ticket version.');
    } finally {
      setDownloadingCode(null);
    }
  };

  const handleSubmitReissue = async (e: FormEvent) => {
    e.preventDefault();
    if (reason.trim().length < 3) {
      setError('Please enter a short reason for reissuing this ticket.');
      return;
    }
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      const res = await walletClient.reissueTicket(bookingId, {
        reason: reason.trim(),
        seatsOrRooms: seatsOrRooms.trim(),
        travelDateTime: travelDateTime.trim() || undefined,
        idempotencyKey: idemKey,
      });
      setShowReissue(false);
      setNotice(
        res.deduplicated
          ? `Duplicate request ignored — version v${res.versionNumber} (${res.ticketCode}) is already active.`
          : `Reissued v${res.versionNumber} (${res.ticketCode}).${
              res.previousTicketCode ? ` Previous version ${res.previousTicketCode} is now SUPERSEDED.` : ''
            }`
      );
      await loadVersions();
      await onReissued();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reissue ticket.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-[#0b1f3a] flex items-center gap-2">
            <History className="w-4 h-4 text-[#1d4ed8]" /> Ticket Version History &amp; Reissuance
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Every modification creates a new verified version and marks older PDFs/QR codes as SUPERSEDED.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => setShowAuditModal(true)}>
            <Maximize2 className="w-3.5 h-3.5 mr-1.5" /> Full Audit Modal
          </Button>
          <Button size="sm" variant="outline" onClick={() => void loadVersions()} disabled={loading}>
            <RefreshCw className={`w-3.5 h-3.5 mr-1 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </Button>
          {canReissue && (
            <Button size="sm" onClick={openReissueForm}>
              <GitBranch className="w-3.5 h-3.5 mr-1.5" /> Reissue Ticket
            </Button>
          )}
        </div>
      </div>

      {error && (
        <div className="bg-rose-50 border border-rose-200 text-rose-900 rounded-xl px-4 py-2.5 text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl px-4 py-2.5 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {showReissue && (
        <form
          onSubmit={handleSubmitReissue}
          className="rounded-xl border border-blue-200 bg-blue-50/50 p-4 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[#0b1f3a]">
              Reissue New Version for {bookingReference}
            </h3>
            <button
              type="button"
              onClick={() => setShowReissue(false)}
              className="p-1 rounded-md text-slate-500 hover:bg-white cursor-pointer"
              aria-label="Close reissue form"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-[11px] text-amber-900 flex items-start gap-2">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span>
              Reissuing generates a fresh ticket code &amp; QR signature. Any previously downloaded ticket PDF becomes{' '}
              <strong>SUPERSEDED</strong> and shows a warning watermark when downloaded or verified.
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <label className="space-y-1">
              <span className="font-semibold text-slate-700 block">Updated Seat / Room Assignment</span>
              <input
                type="text"
                value={seatsOrRooms}
                onChange={(e) => setSeatsOrRooms(e.target.value)}
                maxLength={120}
                placeholder="e.g., 14A (Window) or Room 304"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-[#0b1f3a]"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-slate-700 block">Updated Departure / Check-in Time</span>
              <input
                type="text"
                value={travelDateTime}
                onChange={(e) => setTravelDateTime(e.target.value)}
                maxLength={80}
                placeholder="e.g., 2027-03-10 10:45 IST"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-[#0b1f3a]"
              />
            </label>
          </div>

          <label className="block space-y-1 text-xs">
            <span className="font-semibold text-slate-700 block">
              Reissue Reason <span className="text-rose-600">*</span>
            </span>
            <textarea
              required
              minLength={3}
              maxLength={240}
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g., Upgraded to window seat 14A per passenger request / Updated check-in time"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-[#0b1f3a]"
            />
          </label>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="text-[10px] font-mono text-slate-500">
              Idempotency key: {idemKey.slice(0, 22)}…
            </span>
            <div className="flex items-center gap-2">
              <Button type="button" size="sm" variant="outline" onClick={() => setShowReissue(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={submitting}>
                {submitting ? 'Reissuing...' : 'Issue New Version'}
              </Button>
            </div>
          </div>
        </form>
      )}

      {loading ? (
        <p className="text-xs text-slate-500 py-4">Loading version history...</p>
      ) : versions.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-5 text-xs text-slate-600">
          No ticket versions have been issued yet. Once verified confirmation completes, v1 will appear here with full reissue tracking.
        </div>
      ) : (
        <div className="space-y-3">
          {versions.map((ver) => (
            <div
              key={ver.id}
              className={`rounded-xl border p-4 text-xs transition-colors ${
                ver.isCurrent
                  ? 'border-emerald-200 bg-emerald-50/40'
                  : 'border-slate-200 bg-slate-50/70 opacity-90'
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center rounded-md bg-[#0b1f3a] text-white px-2 py-0.5 text-[10px] font-bold font-mono">
                      v{ver.versionNumber}
                    </span>
                    <span className="font-mono font-bold text-[#0b1f3a]">{ver.ticketCode}</span>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wide ${
                        ver.isCurrent
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                          : ver.isSuperseded
                          ? 'bg-rose-100 text-rose-800 border border-rose-200'
                          : 'bg-amber-100 text-amber-800 border border-amber-200'
                      }`}
                    >
                      {ver.isCurrent ? 'ACTIVE' : ver.status}
                    </span>
                  </div>

                  <p className="text-[11px] text-slate-500">
                    Issued {new Date(ver.issuedAt).toLocaleString()}
                    {ver.reissuedByEmail ? ` by ${ver.reissuedByEmail}` : ''}
                    {ver.voidedAt ? ` · Superseded ${new Date(ver.voidedAt).toLocaleString()}` : ''}
                  </p>

                  {ver.reissueReason && (
                    <p className="text-slate-700">
                      <span className="font-semibold text-[#0b1f3a]">Reason:</span> {ver.reissueReason}
                    </p>
                  )}

                  {ver.changeSummary.length > 0 && (
                    <ul className="flex flex-wrap gap-1.5 pt-1">
                      {ver.changeSummary.map((item, idx) => (
                        <li
                          key={`${ver.id}-chg-${idx}`}
                          className="rounded-md bg-white border border-slate-200 px-2 py-0.5 text-[11px] text-slate-700"
                        >
                          {item}
                        </li>
                      ))}
                    </ul>
                  )}

                  {(ver.previousTicketCode || ver.supersededByTicketCode) && (
                    <p className="text-[11px] text-slate-500 flex flex-wrap items-center gap-1.5 pt-0.5 font-mono">
                      {ver.previousTicketCode && <span>Prev: {ver.previousTicketCode}</span>}
                      {ver.previousTicketCode && ver.supersededByTicketCode && (
                        <ArrowRight className="w-3 h-3" />
                      )}
                      {ver.supersededByTicketCode && (
                        <span className="text-rose-700 font-semibold">
                          Replaced by: {ver.supersededByTicketCode}
                        </span>
                      )}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={downloadingCode === ver.ticketCode}
                    onClick={() => void handleDownloadVersion(ver.ticketCode)}
                  >
                    <Download className="w-3.5 h-3.5 mr-1" />
                    {downloadingCode === ver.ticketCode
                      ? 'Preparing...'
                      : ver.isSuperseded
                      ? 'Archived PDF'
                      : 'Active PDF'}
                  </Button>
                  <Link
                    to={`/tickets/verify/${encodeURIComponent(ver.ticketCode)}`}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1d4ed8] hover:underline px-2 py-1"
                  >
                    Verify <ExternalLink className="w-3 h-3" />
                  </Link>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Full Audit Trail Modal */}
      {showAuditModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-[#061326]/70 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ys-ticket-audit-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowAuditModal(false);
          }}
        >
          <div className="relative w-full max-w-3xl max-h-[88vh] flex flex-col rounded-3xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
            {/* Modal Header */}
            <div className="flex items-start justify-between gap-4 px-6 py-5 bg-gradient-to-r from-[#0b1f3a] to-[#133468] text-white shrink-0">
              <div className="space-y-1">
                <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-sky-200">
                  <ShieldCheck className="w-3.5 h-3.5" /> Immutable Version Audit Trail
                </p>
                <h3 id="ys-ticket-audit-modal-title" className="text-lg sm:text-xl font-bold">
                  Ticket History — {bookingReference}
                </h3>
                <p className="text-xs text-slate-200/90">
                  Complete modification timeline, actor emails, reissuance timestamps, and archived PDF downloads.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAuditModal(false)}
                aria-label="Close audit modal"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* KPI Summary Strip */}
            <div className="grid grid-cols-3 gap-3 px-6 py-4 bg-slate-50 border-b border-slate-200 shrink-0 text-xs">
              <div className="rounded-xl bg-white border border-slate-200 px-3.5 py-2.5">
                <span className="text-[11px] text-slate-500 block">Total Versions</span>
                <span className="text-base font-bold text-[#0b1f3a] font-mono">{versions.length}</span>
              </div>
              <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 px-3.5 py-2.5">
                <span className="text-[11px] text-emerald-700 block">Active Version</span>
                <span className="text-base font-bold text-emerald-900 font-mono">
                  {activeVersion ? `v${activeVersion.versionNumber}` : 'None'}
                </span>
              </div>
              <div className="rounded-xl bg-rose-50/60 border border-rose-200 px-3.5 py-2.5">
                <span className="text-[11px] text-rose-700 block">Superseded</span>
                <span className="text-base font-bold text-rose-900 font-mono">{supersededCount}</span>
              </div>
            </div>

            {/* Chronological Audit Timeline */}
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
              {loading ? (
                <p className="text-xs text-slate-500 py-8 text-center">Loading full audit trail...</p>
              ) : versions.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-5 py-8 text-center text-xs text-slate-600">
                  No issued versions recorded yet for this booking.
                </div>
              ) : (
                <ol className="relative border-l-2 border-slate-200 ml-3 space-y-5 pl-6">
                  {versions.map((ver) => (
                    <li key={`modal-${ver.id}`} className="relative">
                      {/* Timeline Node */}
                      <span
                        aria-hidden="true"
                        className={`absolute -left-[33px] top-2 h-4 w-4 rounded-full border-2 border-white shadow-sm ${
                          ver.isCurrent
                            ? 'bg-emerald-500'
                            : ver.isSuperseded
                            ? 'bg-rose-500'
                            : 'bg-amber-500'
                        }`}
                      />

                      <div
                        className={`rounded-2xl border p-4 text-xs space-y-3 ${
                          ver.isCurrent
                            ? 'border-emerald-200 bg-emerald-50/35'
                            : 'border-slate-200 bg-white'
                        }`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-md bg-[#0b1f3a] text-white px-2 py-0.5 text-[10px] font-bold font-mono">
                              v{ver.versionNumber}
                            </span>
                            <span className="font-mono font-bold text-[#0b1f3a]">{ver.ticketCode}</span>
                            <span
                              className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wide ${
                                ver.isCurrent
                                  ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                                  : ver.isSuperseded
                                  ? 'bg-rose-100 text-rose-800 border border-rose-200'
                                  : 'bg-amber-100 text-amber-800 border border-amber-200'
                              }`}
                            >
                              {ver.isCurrent ? 'ACTIVE' : ver.status}
                            </span>
                          </div>

                          <div className="flex items-center gap-2">
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={downloadingCode === ver.ticketCode}
                              onClick={() => void handleDownloadVersion(ver.ticketCode)}
                            >
                              <Download className="w-3.5 h-3.5 mr-1" />
                              {downloadingCode === ver.ticketCode
                                ? 'Preparing...'
                                : ver.isSuperseded
                                ? 'Archived PDF'
                                : 'Active PDF'}
                            </Button>
                            <Link
                              to={`/tickets/verify/${encodeURIComponent(ver.ticketCode)}`}
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1d4ed8] hover:underline px-2 py-1"
                            >
                              Verify <ExternalLink className="w-3 h-3" />
                            </Link>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] text-slate-600">
                          <div className="flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span>
                              <strong className="text-[#0b1f3a]">Issued:</strong>{' '}
                              {new Date(ver.issuedAt).toLocaleString()}
                            </span>
                          </div>
                          {ver.voidedAt && (
                            <div className="flex items-center gap-1.5 text-rose-700">
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                              <span>
                                <strong>Superseded:</strong> {new Date(ver.voidedAt).toLocaleString()}
                              </span>
                            </div>
                          )}
                          {ver.reissuedByEmail && (
                            <div className="sm:col-span-2">
                              <strong className="text-[#0b1f3a]">Actor:</strong> {ver.reissuedByEmail}
                            </div>
                          )}
                        </div>

                        {ver.reissueReason && (
                          <div className="rounded-xl bg-slate-50 border border-slate-200/80 px-3 py-2 text-[11px] text-slate-700">
                            <strong className="text-[#0b1f3a]">Modification Reason:</strong> {ver.reissueReason}
                          </div>
                        )}

                        {ver.changeSummary.length > 0 && (
                          <div className="space-y-1">
                            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 block">
                              Field Changes Recorded
                            </span>
                            <ul className="flex flex-wrap gap-1.5">
                              {ver.changeSummary.map((item, idx) => (
                                <li
                                  key={`modal-${ver.id}-chg-${idx}`}
                                  className="rounded-md bg-sky-50 border border-sky-200 px-2 py-0.5 text-[11px] text-[#0b1f3a]"
                                >
                                  {item}
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {(ver.previousTicketCode || ver.supersededByTicketCode) && (
                          <div className="pt-2 border-t border-slate-100 text-[11px] font-mono text-slate-500 flex flex-wrap items-center gap-1.5">
                            {ver.previousTicketCode && <span>Prev: {ver.previousTicketCode}</span>}
                            {ver.previousTicketCode && ver.supersededByTicketCode && (
                              <ArrowRight className="w-3 h-3" />
                            )}
                            {ver.supersededByTicketCode && (
                              <span className="text-rose-700 font-semibold">
                                Replaced by: {ver.supersededByTicketCode}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </div>

            {/* Modal Footer */}
            <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-3.5 bg-slate-50 border-t border-slate-200 shrink-0 text-[11px] text-slate-500">
              <span>Archived PDFs carry a diagonal SUPERSEDED watermark automatically.</span>
              <Button size="sm" variant="outline" onClick={() => setShowAuditModal(false)}>
                Close
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
