import { useEffect, useState, useCallback, type FormEvent } from 'react';
import {
  CreditCard,
  RefreshCw,
  ShieldCheck,
  AlertTriangle,
  RotateCcw,
  Tag,
  FileText,
  CheckCircle2,
} from 'lucide-react';
import { Button } from '../ui/Button';
import { apiClient } from '../../services/apiClient';
import { formatINR } from '../../utils/calculations';

export function PaymentsBookingsAdminPanel() {
  const [data, setData] = useState<Record<string, unknown> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [subTab, setSubTab] = useState<'payments' | 'bookings' | 'cancellations' | 'recovery' | 'audit' | 'coupons'>('payments');

  const [couponCode, setCouponCode] = useState('');
  const [couponTitle, setCouponTitle] = useState('');
  const [couponType, setCouponType] = useState<'PERCENT' | 'FIXED_INR'>('PERCENT');
  const [couponValue, setCouponValue] = useState('10');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.getAdminCommerceOverview();
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load commerce overview.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleRefund = async (paymentId: string) => {
    setError(null);
    setNotice(null);
    try {
      await apiClient.adminInitiateRefund(paymentId, {
        reason: 'Admin approved refund',
        adminOverrideForFailedBooking: true,
      });
      setNotice('Refund request submitted to Razorpay Refund API.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Refund failed.');
    }
  };

  const handleRetryTicket = async (bookingId: string) => {
    setError(null);
    setNotice(null);
    try {
      await apiClient.adminRetryTicket(bookingId);
      setNotice('Verified ticket PDF issued successfully.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ticket generation blocked.');
    }
  };

  const handleReconcile = async (bookingId: string) => {
    setError(null);
    setNotice(null);
    try {
      const res = await apiClient.adminReconcileBooking(bookingId);
      setNotice(String(res['message'] ?? 'Reconciliation complete.'));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reconciliation failed.');
    }
  };

  const handleConfirmCancellation = async (requestId: string) => {
    setError(null);
    setNotice(null);
    try {
      await apiClient.adminConfirmProviderCancellation(requestId, {
        providerCancellationRef: `ADMIN-CANCEL-${Date.now()}`,
        notes: 'Verified cancellation confirmation by admin.',
      });
      setNotice('Provider cancellation confirmed; refund is now unlocked.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to confirm provider cancellation.');
    }
  };

  const handleCreateCoupon = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await apiClient.adminCreateCoupon({
        code: couponCode.trim().toUpperCase(),
        title: couponTitle.trim(),
        discountType: couponType,
        discountValue: Number(couponValue),
      });
      setCouponCode('');
      setCouponTitle('');
      setNotice('Coupon created.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create coupon.');
    }
  };

  if (loading && !data) {
    return <div className="bg-white rounded-2xl border border-slate-200 p-8 text-sm text-slate-500">Loading commerce dashboard...</div>;
  }

  const paymentConfig = (data?.['paymentConfig'] as Record<string, unknown>) ?? {};
  const metrics = (data?.['metrics'] as Record<string, number>) ?? {};
  const payments = (data?.['payments'] as Array<Record<string, unknown>>) ?? [];
  const bookings = (data?.['bookings'] as Array<Record<string, unknown>>) ?? [];
  const cancelReqs = (data?.['cancellationRequests'] as Array<Record<string, unknown>>) ?? [];
  const recoveryJobs = (data?.['recoveryJobs'] as Array<Record<string, unknown>>) ?? [];
  const auditLogs = (data?.['auditLogs'] as Array<Record<string, unknown>>) ?? [];
  const coupons = (data?.['coupons'] as Array<Record<string, unknown>>) ?? [];
  const categories = (data?.['categories'] as Array<Record<string, unknown>>) ?? [];

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-2xl border border-slate-200 p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-[#0b1f3a] flex items-center gap-2">
            <CreditCard className="w-5 h-5 text-[#1d4ed8]" /> Payments, Bookings & Refunds Control Center
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Razorpay Mode: <span className="font-mono font-semibold">{String(paymentConfig['mode'] ?? 'not_configured')}</span> ·
            Webhook: <span className="font-semibold">{paymentConfig['webhookConfigured'] ? 'Configured' : 'Missing RAZORPAY_WEBHOOK_SECRET'}</span>
          </p>
        </div>
        <Button size="sm" variant="outline" onClick={() => void load()} disabled={loading}>
          <RefreshCw className="w-3.5 h-3.5 mr-1.5" /> Refresh
        </Button>
      </div>

      {error && <div className="bg-rose-50 border border-rose-200 text-rose-900 rounded-xl p-3.5 text-sm flex items-center gap-2"><AlertTriangle className="w-4 h-4" />{error}</div>}
      {notice && <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl p-3.5 text-sm flex items-center gap-2"><CheckCircle2 className="w-4 h-4" />{notice}</div>}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <p className="text-xs text-slate-500">Captured Revenue</p>
          <p className="text-xl font-bold font-mono text-[#0b1f3a] mt-1">{formatINR(metrics['capturedTotalInr'] ?? 0)}</p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <p className="text-xs text-slate-500">Refunded</p>
          <p className="text-xl font-bold font-mono text-purple-700 mt-1">{formatINR(metrics['refundedTotalInr'] ?? 0)}</p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <p className="text-xs text-slate-500">Confirmed Bookings</p>
          <p className="text-xl font-bold font-mono text-emerald-700 mt-1">{metrics['confirmedBookings'] ?? 0}</p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <p className="text-xs text-slate-500">Recovery Queue</p>
          <p className="text-xl font-bold font-mono text-amber-700 mt-1">{metrics['recoveryQueueCount'] ?? 0}</p>
        </div>
      </div>

      {/* Provider Payment Flow Matrix */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5">
        <h3 className="text-sm font-bold text-[#0b1f3a] mb-3">Provider Readiness Across All 8 Categories</h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
          {categories.map((c) => (
            <div key={String(c['category'])} className="rounded-xl border border-slate-200 p-3 bg-slate-50">
              <p className="font-bold text-[#0b1f3a]">{String(c['category'])}</p>
              <p className="text-slate-500 truncate">{String(c['providerName'])}</p>
              <p className={`mt-1 font-semibold ${c['paymentFlow'] === 'merchant_collect' ? 'text-emerald-700' : 'text-amber-700'}`}>
                {String(c['paymentFlow'])}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-2">
        {(['payments', 'bookings', 'cancellations', 'recovery', 'audit', 'coupons'] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setSubTab(t)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize cursor-pointer ${
              subTab === t ? 'bg-[#0b1f3a] text-white' : 'bg-white border border-slate-200 text-slate-600'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {subTab === 'payments' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 overflow-x-auto">
          {payments.length === 0 ? (
            <p className="text-sm text-slate-500">No gateway transactions recorded yet.</p>
          ) : (
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3">Ref / Order</th>
                  <th className="py-2 pr-3">Customer</th>
                  <th className="py-2 pr-3">Method</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3 text-right">Amount</th>
                  <th className="py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {payments.map((p) => (
                  <tr key={String(p['id'])}>
                    <td className="py-2.5 pr-3 font-mono">{String(p['paymentReference'] ?? p['bookingRef'])}</td>
                    <td className="py-2.5 pr-3">{String(p['customerName'])}</td>
                    <td className="py-2.5 pr-3">{String(p['method'])}</td>
                    <td className="py-2.5 pr-3 font-semibold">{String(p['status'])}</td>
                    <td className="py-2.5 pr-3 text-right font-mono">{formatINR(Number(p['amountInr']))}</td>
                    <td className="py-2.5 text-right space-x-1.5">
                      <Button size="sm" variant="outline" onClick={() => void handleReconcile(String(p['bookingId']))}>
                        Reconcile
                      </Button>
                      {['CAPTURED', 'PARTIALLY_REFUNDED'].includes(String(p['status'])) && (
                        <Button size="sm" variant="outline" onClick={() => void handleRefund(String(p['id']))}>
                          <RotateCcw className="w-3 h-3 mr-1" /> Refund
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {subTab === 'bookings' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 pr-3">Ref</th>
                <th className="py-2 pr-3">Category & Title</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2 pr-3">Ticket</th>
                <th className="py-2 pr-3 text-right">Total</th>
                <th className="py-2 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {bookings.map((b) => (
                <tr key={String(b['id'])}>
                  <td className="py-2.5 pr-3 font-mono">{String(b['reference'])}</td>
                  <td className="py-2.5 pr-3">{String(b['type'])} · {String(b['title'])}</td>
                  <td className="py-2.5 pr-3 font-semibold">{String(b['status'])}</td>
                  <td className="py-2.5 pr-3">{String(b['ticketStatus'])}</td>
                  <td className="py-2.5 pr-3 text-right font-mono">{formatINR(Number(b['totalAmountInr']))}</td>
                  <td className="py-2.5 text-right">
                    <Button size="sm" variant="outline" onClick={() => void handleRetryTicket(String(b['id']))}>
                      <FileText className="w-3 h-3 mr-1" /> Retry Ticket
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {subTab === 'cancellations' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3 text-xs">
          {cancelReqs.length === 0 ? (
            <p className="text-slate-500">No cancellation requests submitted yet.</p>
          ) : (
            cancelReqs.map((c) => (
              <div key={String(c['id'])} className="border border-slate-200 rounded-xl p-4 flex flex-wrap justify-between gap-3">
                <div>
                  <p className="font-bold text-[#0b1f3a]">Stage: {String(c['stage'])}</p>
                  <p className="text-slate-600">{String(c['reason'])}</p>
                  <p className="text-slate-500">Refundable: {formatINR(Number(c['refundableAmountInr']))}</p>
                </div>
                {c['stage'] === 'REQUESTED' && (
                  <Button size="sm" variant="outline" onClick={() => void handleConfirmCancellation(String(c['id']))}>
                    <ShieldCheck className="w-3.5 h-3.5 mr-1" /> Confirm Provider Cancelled
                  </Button>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {subTab === 'recovery' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-2.5 text-xs">
          {recoveryJobs.length === 0 ? (
            <p className="text-slate-500">Recovery queue is clear.</p>
          ) : (
            recoveryJobs.map((j) => (
              <div key={String(j['id'])} className="border border-slate-200 rounded-xl p-3 flex justify-between gap-3">
                <div>
                  <p className="font-mono font-bold text-[#0b1f3a]">{String(j['jobType'])} · {String(j['status'])}</p>
                  <p className="text-slate-600">{String(j['lastError'] ?? 'Queued for safe reconciliation')}</p>
                </div>
                <span className="font-mono text-slate-500">Attempts: {String(j['attempts'])}/{String(j['maxAttempts'])}</span>
              </div>
            ))
          )}
        </div>
      )}

      {subTab === 'audit' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-2 text-xs">
          {auditLogs.length === 0 ? (
            <p className="text-slate-500">No financial audit events yet.</p>
          ) : (
            auditLogs.map((a) => (
              <div key={String(a['id'])} className="border-b border-slate-100 pb-2">
                <p className="font-semibold text-[#0b1f3a]">[{String(a['severity'])}] {String(a['eventType'])}</p>
                <p className="text-slate-600">{String(a['message'])}</p>
              </div>
            ))
          )}
        </div>
      )}

      {subTab === 'coupons' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
          <form onSubmit={handleCreateCoupon} className="grid grid-cols-1 sm:grid-cols-5 gap-2.5 items-end">
            <div>
              <label className="text-xs text-slate-500 block mb-1">Code</label>
              <input required value={couponCode} onChange={(e) => setCouponCode(e.target.value)} placeholder="TRIP10" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs uppercase" />
            </div>
            <div>
              <label className="text-xs text-slate-500 block mb-1">Title</label>
              <input required value={couponTitle} onChange={(e) => setCouponTitle(e.target.value)} placeholder="10% off" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="text-xs text-slate-500 block mb-1">Type</label>
              <select value={couponType} onChange={(e) => setCouponType(e.target.value as 'PERCENT' | 'FIXED_INR')} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs">
                <option value="PERCENT">Percent (%)</option>
                <option value="FIXED_INR">Fixed (₹)</option>
              </select>
            </div>
            <div>
              <label className="text-xs text-slate-500 block mb-1">Value</label>
              <input required type="number" min="1" value={couponValue} onChange={(e) => setCouponValue(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            </div>
            <Button type="submit" size="sm"><Tag className="w-3.5 h-3.5 mr-1" /> Add Coupon</Button>
          </form>
          <div className="divide-y divide-slate-100 text-xs">
            {coupons.map((cp) => (
              <div key={String(cp['id'])} className="py-2 flex justify-between">
                <span className="font-mono font-bold text-[#0b1f3a]">{String(cp['code'])} — {String(cp['title'])}</span>
                <span className="text-slate-500">{String(cp['discountType'])}: {String(cp['discountValue'])}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
