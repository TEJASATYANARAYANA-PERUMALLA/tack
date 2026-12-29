import { useEffect, useState, useCallback, type FormEvent } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  ArrowLeft,
  Tag,
  RefreshCw,
  Users,
  ExternalLink,
  Clock,
  FileText,
  Lock,
} from 'lucide-react';
import { Button } from '../components/ui/Button';
import { apiClient } from '../services/apiClient';
import { formatINR } from '../utils/calculations';

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
      on: (event: string, handler: (resp: Record<string, unknown>) => void) => void;
    };
  }
}

function loadRazorpayCheckoutScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (window.Razorpay) {
      resolve(true);
      return;
    }
    const existing = document.querySelector<HTMLScriptElement>('script[src="https://checkout.razorpay.com/v1/checkout.js"]');
    if (existing) {
      existing.addEventListener('load', () => resolve(Boolean(window.Razorpay)), { once: true });
      existing.addEventListener('error', () => resolve(false), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(Boolean(window.Razorpay));
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

interface CheckoutData {
  booking: {
    id: string;
    reference: string;
    type: string;
    title: string;
    subtitle: string;
    travelDate: string;
    travelDateTime: string;
    travelers: number;
    customerName: string;
    provider: string;
    providerCheckoutUrl?: string | null;
    seatsOrRooms: string;
    cancellationPolicy: string;
    status: string;
    paymentStatus: string;
    ticketStatus: string;
    quoteExpiresAt?: string | null;
    revalidatedAmountInr?: number | null;
    priceChangePending: boolean;
    details: Record<string, string>;
    pricing: {
      baseAmountInr: number;
      taxAmountInr: number;
      serviceFeeInr: number;
      providerFeeInr: number;
      discountAmountInr: number;
      couponCode: string | null;
      totalAmountInr: number;
      currency: string;
    };
  };
  passengers: Array<{
    fullName: string;
    passengerType: string;
    age?: number | null;
    email?: string;
    phone?: string;
    seatPreference?: string;
  }>;
  guests: Array<{
    fullName: string;
    roomNumberLabel: string;
    guestType: string;
    specialRequests?: string;
  }>;
  latestPayment: {
    id: string;
    paymentReference?: string;
    providerOrderId?: string;
    providerPaymentId?: string;
    status: string;
    amountInr: number;
    method: string;
    failureReason?: string | null;
  } | null;
  capability: {
    providerCode: string;
    providerName: string;
    configured: boolean;
    supportsDirectBooking: boolean;
    paymentFlow: 'merchant_collect' | 'provider_redirect' | 'unavailable';
    reason: string;
    handoffNotice?: string;
  };
  paymentConfig: {
    razorpayConfigured: boolean;
    webhookConfigured: boolean;
    mode: 'live' | 'test' | 'not_configured';
    keyId: string | null;
  };
}

export function CheckoutPage() {
  const { bookingId } = useParams<{ bookingId: string }>();
  const navigate = useNavigate();

  const [data, setData] = useState<CheckoutData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [couponInput, setCouponInput] = useState('');
  const [applyingCoupon, setApplyingCoupon] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [processingPay, setProcessingPay] = useState(false);
  const [reconciling, setReconciling] = useState(false);
  const [travelerName, setTravelerName] = useState('');
  const [travelerEmail, setTravelerEmail] = useState('');
  const [travelerPhone, setTravelerPhone] = useState('');
  const [savingTraveler, setSavingTraveler] = useState(false);

  const fetchCheckout = useCallback(async () => {
    if (!bookingId) return;
    setLoading(true);
    setError(null);
    try {
      const res = (await apiClient.getCheckoutDetails(bookingId)) as unknown as CheckoutData;
      setData(res);
      setCouponInput(res.booking.pricing.couponCode ?? '');
      const firstP = res.passengers[0];
      const firstG = res.guests[0];
      setTravelerName(firstP?.fullName ?? firstG?.fullName ?? res.booking.customerName ?? '');
      setTravelerEmail(firstP?.email ?? '');
      setTravelerPhone(firstP?.phone ?? '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load checkout details.');
    } finally {
      setLoading(false);
    }
  }, [bookingId]);

  useEffect(() => {
    void fetchCheckout();
  }, [fetchCheckout]);

  const handleApplyCoupon = async (e: FormEvent) => {
    e.preventDefault();
    if (!bookingId) return;
    setApplyingCoupon(true);
    setError(null);
    setNotice(null);
    try {
      await apiClient.applyCheckoutCoupon(bookingId, couponInput.trim());
      setNotice(couponInput.trim() ? 'Coupon validated and applied on the server.' : 'Coupon removed.');
      await fetchCheckout();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Coupon could not be applied.');
    } finally {
      setApplyingCoupon(false);
    }
  };

  const handleSaveTraveler = async () => {
    if (!bookingId || !data || !travelerName.trim()) return;
    setSavingTraveler(true);
    setError(null);
    try {
      if (data.booking.type === 'Hotel') {
        await apiClient.updateCheckoutTravelers(bookingId, {
          guests: [
            {
              fullName: travelerName.trim(),
              isPrimaryGuest: true,
              guestType: 'ADULT',
              roomNumberLabel: data.booking.seatsOrRooms || 'Room 1',
              email: travelerEmail.trim(),
              phone: travelerPhone.trim(),
            },
          ],
        });
      } else {
        await apiClient.updateCheckoutTravelers(bookingId, {
          passengers: [
            {
              fullName: travelerName.trim(),
              passengerType: 'ADULT',
              email: travelerEmail.trim(),
              phone: travelerPhone.trim(),
            },
          ],
        });
      }
      setNotice('Traveler contact details saved securely.');
      await fetchCheckout();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save traveler details.');
    } finally {
      setSavingTraveler(false);
    }
  };

  const handleRevalidate = async () => {
    if (!bookingId) return;
    setError(null);
    setNotice(null);
    try {
      await apiClient.revalidateCheckout(bookingId);
      setNotice('Fare quote revalidated and held for 15 minutes.');
      await fetchCheckout();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Revalidation failed.');
    }
  };

  const handleApprovePrice = async () => {
    if (!bookingId) return;
    setError(null);
    try {
      await apiClient.approveCheckoutPrice(bookingId);
      setNotice('Updated fare approved. You may proceed to payment.');
      await fetchCheckout();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to approve updated price.');
    }
  };

  const handleReconcile = async () => {
    if (!bookingId) return;
    setReconciling(true);
    setError(null);
    try {
      const res = await apiClient.reconcileCheckoutPayment(bookingId);
      setNotice(res.message);
      await fetchCheckout();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reconciliation check failed.');
    } finally {
      setReconciling(false);
    }
  };

  const handlePayNow = async () => {
    if (!bookingId || !data || processingPay) return;
    if (!termsAccepted) {
      setError('Please accept the booking terms and cancellation policy before proceeding.');
      return;
    }

    setProcessingPay(true);
    setError(null);
    setNotice(null);

    try {
      const order = await apiClient.initiateCheckoutPayment(bookingId, true);
      const loaded = await loadRazorpayCheckoutScript();
      if (!loaded || !window.Razorpay) {
        setError('Unable to load Razorpay Standard Checkout script. Check your internet connection and retry.');
        setProcessingPay(false);
        return;
      }

      const rzp = new window.Razorpay({
        key: order.keyId,
        amount: order.amountPaise,
        currency: order.currency,
        name: 'YatraSaathi AI',
        description: `${data.booking.type} • ${data.booking.title} (${order.bookingReference})`,
        order_id: order.orderId,
        prefill: {
          name: travelerName || order.customerName,
          email: travelerEmail || undefined,
          contact: travelerPhone || undefined,
        },
        theme: { color: '#0b1f3a' },
        modal: {
          ondismiss: () => {
            setProcessingPay(false);
            setNotice('Checkout window closed. No duplicate order was created — you can resume payment or reconcile status anytime.');
          },
        },
        handler: async (resp: Record<string, unknown>) => {
          try {
            const verification = await apiClient.verifyCheckoutPayment(bookingId, {
              razorpayOrderId: String(resp['razorpay_order_id'] ?? order.orderId),
              razorpayPaymentId: String(resp['razorpay_payment_id'] ?? ''),
              razorpaySignature: String(resp['razorpay_signature'] ?? ''),
            });
            setNotice(verification.orchestrationMessage);
            navigate(`/bookings/${bookingId}`);
          } catch (vErr) {
            setError(
              vErr instanceof Error
                ? `Payment captured at gateway but server verification reported: ${vErr.message}. Use "Verify Payment Status" below.`
                : 'Payment verification failed.'
            );
            await fetchCheckout();
          } finally {
            setProcessingPay(false);
          }
        },
      });

      rzp.on('payment.failed', (resp: Record<string, unknown>) => {
        const errObj = (resp['error'] as Record<string, unknown> | undefined) ?? {};
        setError(`Payment failed: ${String(errObj['description'] ?? 'Transaction declined by bank or UPI app.')}`);
        setProcessingPay(false);
        void fetchCheckout();
      });

      rzp.open();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start Razorpay checkout.');
      setProcessingPay(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-16 text-center text-slate-600">
        <div className="w-8 h-8 mx-auto mb-3 rounded-full border-2 border-slate-200 border-t-[#1d4ed8] animate-spin" />
        Loading secure checkout...
      </div>
    );
  }

  if (!data) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 space-y-4">
        <div className="bg-white rounded-2xl border border-rose-200 p-8 text-center">
          <AlertTriangle className="w-10 h-10 text-rose-600 mx-auto mb-3" />
          <h1 className="text-xl font-bold text-[#0b1f3a]">Checkout Session Unavailable</h1>
          <p className="text-sm text-slate-600 mt-1">{error ?? 'Booking record was not found.'}</p>
          <Link to="/bookings" className="inline-block mt-5 text-sm font-semibold text-[#1d4ed8] hover:underline">
            Go to My Bookings
          </Link>
        </div>
      </div>
    );
  }

  const { booking, capability, paymentConfig, latestPayment } = data;
  const isPaid = booking.paymentStatus === 'CAPTURED';
  const quoteExpired = Boolean(booking.quoteExpiresAt && new Date(booking.quoteExpiresAt).getTime() < Date.now());
  const canPayWithRazorpay =
    !isPaid &&
    capability.paymentFlow === 'merchant_collect' &&
    paymentConfig.razorpayConfigured &&
    !quoteExpired &&
    !booking.priceChangePending;

  return (
    <div className="bg-[#f7f9fc] min-h-[calc(100vh-4rem)] py-8">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Link to="/bookings" className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#1d4ed8]">
              <ArrowLeft className="w-3.5 h-3.5" /> Back to My Bookings
            </Link>
            <h1 className="text-2xl font-bold text-[#0b1f3a] mt-1">Unified Travel Checkout</h1>
            <p className="text-xs text-slate-500 font-mono">
              Ref: {booking.reference} · {booking.type} · Status: {booking.status}
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-lg">
            <Lock className="w-3.5 h-3.5" />
            Server-verified pricing · Razorpay Standard Checkout
          </div>
        </div>

        {error && (
          <div className="bg-rose-50 border border-rose-200 text-rose-900 rounded-xl p-4 text-sm flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-rose-600" />
            <span>{error}</span>
          </div>
        )}

        {notice && (
          <div className="bg-blue-50 border border-blue-200 text-blue-900 rounded-xl p-4 text-sm flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0 text-[#1d4ed8]" />
            <span>{notice}</span>
          </div>
        )}

        {isPaid && (
          <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="text-sm text-emerald-900">
              <p className="font-bold">Payment already captured for {booking.reference}</p>
              <p className="text-xs">View your booking timeline, provider confirmation status, and downloadable documents.</p>
            </div>
            <Link to={`/bookings/${booking.id}`}>
              <Button size="sm">View Booking Details</Button>
            </Link>
          </div>
        )}

        {capability.paymentFlow !== 'merchant_collect' && !isPaid && (
          <div className="bg-amber-50 border border-amber-300 rounded-2xl p-5 space-y-2">
            <div className="flex items-center gap-2 text-amber-900 font-bold text-sm">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              {capability.paymentFlow === 'provider_redirect'
                ? 'External Provider Checkout Required'
                : 'Live Provider Booking Not Connected — Payment Disabled'}
            </div>
            <p className="text-xs text-amber-900/90 leading-relaxed">{capability.reason}</p>
            {capability.handoffNotice && (
              <p className="text-xs text-amber-800">{capability.handoffNotice}</p>
            )}
            <p className="text-xs text-amber-900 font-medium">
              YatraSaathi AI will never charge your card or UPI or issue a fake PNR when an authorized booking provider is unavailable.
            </p>
            {booking.providerCheckoutUrl && (
              <a
                href={booking.providerCheckoutUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 mt-2 text-xs font-semibold text-[#1d4ed8] hover:underline"
              >
                Continue on {booking.provider} <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
        )}

        {capability.paymentFlow === 'merchant_collect' && !paymentConfig.razorpayConfigured && !isPaid && (
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-5 text-sm text-amber-900">
            <p className="font-bold">Razorpay Payment Gateway Not Configured</p>
            <p className="text-xs mt-1">
              Set <code className="font-mono">RAZORPAY_KEY_ID</code>, <code className="font-mono">RAZORPAY_KEY_SECRET</code>, and{' '}
              <code className="font-mono">RAZORPAY_WEBHOOK_SECRET</code> on the server to enable live or test-mode checkout.
            </p>
          </div>
        )}

        {capability.paymentFlow === 'merchant_collect' && quoteExpired && !isPaid && (
          <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-sm text-rose-900">
              <Clock className="w-4 h-4" />
              <span>Your fare quote expired. Revalidate before paying.</span>
            </div>
            <Button size="sm" variant="outline" onClick={handleRevalidate}>
              <RefreshCw className="w-3.5 h-3.5 mr-1.5" /> Revalidate Fare
            </Button>
          </div>
        )}

        {booking.priceChangePending && !isPaid && (
          <div className="bg-amber-50 border border-amber-300 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="text-sm text-amber-900">
              <p className="font-bold">Updated fare requires your approval</p>
              <p className="text-xs">
                Previous: {formatINR(booking.pricing.totalAmountInr)} → Revalidated:{' '}
                {formatINR(booking.revalidatedAmountInr ?? booking.pricing.totalAmountInr)}
              </p>
            </div>
            <Button size="sm" onClick={handleApprovePrice}>Approve New Fare</Button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left: Itinerary, Travelers, Policy */}
          <div className="lg:col-span-2 space-y-6">
            <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wide text-[#1d4ed8]">{booking.type}</span>
                  <h2 className="text-xl font-bold text-[#0b1f3a] mt-0.5">{booking.title}</h2>
                  <p className="text-sm text-slate-600">{booking.subtitle || booking.provider}</p>
                </div>
                <span className="text-xs font-mono bg-slate-100 text-slate-700 px-2.5 py-1 rounded-md">
                  {booking.travelDateTime || booking.travelDate}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-3 border-t border-slate-100 text-xs">
                <div>
                  <span className="text-slate-500 block">Provider</span>
                  <span className="font-semibold text-[#0b1f3a]">{booking.provider}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Travelers / Guests</span>
                  <span className="font-semibold text-[#0b1f3a]">{booking.travelers}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Seats / Rooms</span>
                  <span className="font-semibold text-[#0b1f3a]">{booking.seatsOrRooms || 'Assigned on confirmation'}</span>
                </div>
              </div>
            </div>

            {/* Passenger / Guest Contact Form */}
            <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-[#1d4ed8]" />
                <h3 className="text-base font-bold text-[#0b1f3a]">
                  {booking.type === 'Hotel' ? 'Primary Guest Details' : 'Primary Passenger Details'}
                </h3>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="text-xs font-medium text-slate-600 block mb-1">Full Name</label>
                  <input
                    type="text"
                    value={travelerName}
                    onChange={(e) => setTravelerName(e.target.value)}
                    disabled={isPaid}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]/30"
                    placeholder="As on ID document"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-600 block mb-1">Email</label>
                  <input
                    type="email"
                    value={travelerEmail}
                    onChange={(e) => setTravelerEmail(e.target.value)}
                    disabled={isPaid}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]/30"
                    placeholder="For e-ticket & receipt"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-600 block mb-1">Phone</label>
                  <input
                    type="tel"
                    value={travelerPhone}
                    onChange={(e) => setTravelerPhone(e.target.value)}
                    disabled={isPaid}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]/30"
                    placeholder="+91 ..."
                  />
                </div>
              </div>
              {!isPaid && (
                <div className="flex items-center justify-between gap-3">
                  <p className="text-[11px] text-slate-500">
                    YatraSaathi AI never stores raw card numbers, CVV, UPI PINs, or full government ID numbers.
                  </p>
                  <Button size="sm" variant="outline" onClick={handleSaveTraveler} disabled={savingTraveler}>
                    {savingTraveler ? 'Saving...' : 'Save Details'}
                  </Button>
                </div>
              )}
            </div>

            {/* Cancellation Policy & Terms */}
            <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#1d4ed8]" />
                <h3 className="text-base font-bold text-[#0b1f3a]">Cancellation Policy & Terms</h3>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">{booking.cancellationPolicy}</p>
              <label className="flex items-start gap-2.5 pt-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={termsAccepted}
                  onChange={(e) => setTermsAccepted(e.target.checked)}
                  disabled={isPaid}
                  className="mt-0.5 rounded border-slate-300 text-[#1d4ed8]"
                />
                <span className="text-xs text-slate-700">
                  I agree to the fare breakdown, provider rules, and cancellation policy. I understand official tickets are issued only after verified provider confirmation.
                </span>
              </label>
            </div>
          </div>

          {/* Right: Server-Calculated Fare Breakdown & Pay Button */}
          <div className="space-y-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4 sticky top-20">
              <h3 className="text-base font-bold text-[#0b1f3a]">Fare Breakdown</h3>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between text-slate-600">
                  <span>Base Fare</span>
                  <span className="font-mono tabular-nums">{formatINR(booking.pricing.baseAmountInr)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Taxes & GST</span>
                  <span className="font-mono tabular-nums">{formatINR(booking.pricing.taxAmountInr)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Service Fee</span>
                  <span className="font-mono tabular-nums">{formatINR(booking.pricing.serviceFeeInr)}</span>
                </div>
                {booking.pricing.providerFeeInr > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>Provider Fee</span>
                    <span className="font-mono tabular-nums">{formatINR(booking.pricing.providerFeeInr)}</span>
                  </div>
                )}
                {booking.pricing.discountAmountInr > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>Discount ({booking.pricing.couponCode})</span>
                    <span className="font-mono tabular-nums">- {formatINR(booking.pricing.discountAmountInr)}</span>
                  </div>
                )}
                <div className="border-t border-slate-200 pt-3 flex justify-between font-bold text-[#0b1f3a] text-base">
                  <span>Total Payable</span>
                  <span className="font-mono tabular-nums">{formatINR(booking.pricing.totalAmountInr)}</span>
                </div>
              </div>

              {!isPaid && (
                <form onSubmit={handleApplyCoupon} className="flex gap-2 pt-2">
                  <div className="relative flex-1">
                    <Tag className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                    <input
                      type="text"
                      value={couponInput}
                      onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                      placeholder="Coupon code"
                      className="w-full pl-8 pr-2.5 py-2 text-xs rounded-lg border border-slate-300 uppercase focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]/30"
                    />
                  </div>
                  <Button type="submit" size="sm" variant="outline" disabled={applyingCoupon}>
                    {applyingCoupon ? '...' : 'Apply'}
                  </Button>
                </form>
              )}

              <Button
                className="w-full"
                disabled={!canPayWithRazorpay || processingPay}
                onClick={handlePayNow}
              >
                <CreditCard className="w-4 h-4 mr-2" />
                {processingPay
                  ? 'Opening Secure Checkout...'
                  : paymentConfig.mode === 'test'
                  ? `Pay ${formatINR(booking.pricing.totalAmountInr)} (Test Mode)`
                  : `Pay ${formatINR(booking.pricing.totalAmountInr)}`}
              </Button>

              {latestPayment?.providerOrderId && !isPaid && (
                <Button
                  className="w-full"
                  size="sm"
                  variant="outline"
                  onClick={handleReconcile}
                  disabled={reconciling}
                >
                  <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
                  {reconciling ? 'Checking Gateway...' : 'Verify Payment Status'}
                </Button>
              )}

              <div className="text-[11px] text-slate-500 flex items-center gap-1.5 justify-center">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                UPI, Cards, Net Banking & Wallets via Razorpay
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
