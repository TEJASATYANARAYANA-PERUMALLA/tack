import { env, hasRazorpayCredentials } from '../config/env.ts';
import {
  safeProviderFetch,
  type ProviderHealthReport,
  type TravelProviderAdapter,
} from './types.ts';

const RAZORPAY_BASE_URL = 'https://api.razorpay.com/v1';

/**
 * Razorpay Payments Adapter (server-side only).
 * Never handles or stores raw card numbers, PAN, or CVV.
 */
export class RazorpayPaymentsAdapter implements TravelProviderAdapter {
  readonly code = 'razorpay';
  readonly name = 'Razorpay Payments';
  readonly category = 'Payments' as const;
  readonly envVarNames = ['RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET', 'RAZORPAY_WEBHOOK_SECRET'] as const;
  readonly supportsDirectBooking = false;
  readonly supportsCancellation = true;

  get environment(): 'sandbox' | 'production' {
    return env.providers.razorpayKeyId.startsWith('rzp_live_') ? 'production' : 'sandbox';
  }

  isConfigured(): boolean {
    return hasRazorpayCredentials();
  }

  private authHeader(): string {
    return `Basic ${Buffer.from(
      `${env.providers.razorpayKeyId}:${env.providers.razorpayKeySecret}`
    ).toString('base64')}`;
  }

  getCheckoutPublicKeyId(): string | null {
    return env.providers.razorpayKeyId || null;
  }

  async healthCheck(): Promise<ProviderHealthReport> {
    const checkedAt = new Date().toISOString();
    if (!this.isConfigured()) {
      return {
        providerCode: this.code,
        name: this.name,
        category: this.category,
        environment: this.environment,
        configured: false,
        status: 'NOT_CONFIGURED',
        latencyMs: 0,
        errorCode: 'NOT_CONFIGURED',
        message: 'RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET are not configured on the server.',
        checkedAt,
      };
    }

    const res = await safeProviderFetch<{ items?: unknown[] }>(
      `${RAZORPAY_BASE_URL}/orders?count=1`,
      { method: 'GET', headers: { Authorization: this.authHeader() }, timeoutMs: 5000, maxRetries: 1 }
    );
    return {
      providerCode: this.code,
      name: this.name,
      category: this.category,
      environment: this.environment,
      configured: true,
      status: res.ok ? 'OK' : res.errorCode === 'UNAUTHORIZED' ? 'DEGRADED' : 'UNAVAILABLE',
      latencyMs: res.latencyMs,
      errorCode: res.ok ? undefined : res.errorCode,
      message: res.ok ? `Razorpay API reachable (${this.environment}).` : res.message,
      checkedAt,
    };
  }

  async createOrder(params: {
    amountPaise: number;
    currency: 'INR';
    receipt: string;
    notes?: Record<string, string>;
  }): Promise<{ orderId: string; mode: 'live' | 'sandbox' } | { status: 'NOT_CONFIGURED'; message: string }> {
    if (!this.isConfigured()) {
      return {
        status: 'NOT_CONFIGURED',
        message: 'Razorpay credentials (RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET) are not configured on the server.',
      };
    }

    const res = await safeProviderFetch<{ id?: string }>(`${RAZORPAY_BASE_URL}/orders`, {
      method: 'POST',
      headers: { Authorization: this.authHeader() },
      timeoutMs: 8000,
      maxRetries: 0,
      body: {
        amount: params.amountPaise,
        currency: params.currency,
        receipt: params.receipt.slice(0, 40),
        ...(params.notes ? { notes: params.notes } : {}),
      },
    });

    if (!res.ok || !res.data?.id) {
      throw new Error(
        res.ok
          ? 'Payment provider returned an invalid order response.'
          : `Payment provider rejected order creation (${res.errorCode}).`
      );
    }

    return { orderId: res.data.id, mode: this.environment === 'production' ? 'live' : 'sandbox' };
  }

  async fetchOrder(orderId: string): Promise<
    | { ok: true; order: { id: string; amount: number; amount_paid: number; amount_due: number; currency: string; status: string; receipt?: string } }
    | { ok: false; status: 'NOT_CONFIGURED' | 'ERROR'; message: string }
  > {
    if (!this.isConfigured()) {
      return { ok: false, status: 'NOT_CONFIGURED', message: 'Razorpay is not configured on the server.' };
    }
    const res = await safeProviderFetch<{
      id: string;
      amount: number;
      amount_paid: number;
      amount_due: number;
      currency: string;
      status: string;
      receipt?: string;
    }>(`${RAZORPAY_BASE_URL}/orders/${encodeURIComponent(orderId)}`, {
      method: 'GET',
      headers: { Authorization: this.authHeader() },
      timeoutMs: 6000,
      maxRetries: 1,
    });
    if (!res.ok || !res.data?.id) {
      return { ok: false, status: 'ERROR', message: res.ok ? 'Invalid order payload.' : res.message };
    }
    return { ok: true, order: res.data };
  }

  async fetchPayment(paymentId: string): Promise<
    | {
        ok: true;
        payment: {
          id: string;
          order_id?: string;
          status: string;
          amount: number;
          amount_refunded?: number;
          currency: string;
          method?: string;
          captured?: boolean;
          error_code?: string;
          error_description?: string;
        };
      }
    | { ok: false; status: 'NOT_CONFIGURED' | 'ERROR'; message: string }
  > {
    if (!this.isConfigured()) {
      return { ok: false, status: 'NOT_CONFIGURED', message: 'Razorpay is not configured on the server.' };
    }
    const res = await safeProviderFetch<{
      id: string;
      order_id?: string;
      status: string;
      amount: number;
      amount_refunded?: number;
      currency: string;
      method?: string;
      captured?: boolean;
      error_code?: string;
      error_description?: string;
    }>(`${RAZORPAY_BASE_URL}/payments/${encodeURIComponent(paymentId)}`, {
      method: 'GET',
      headers: { Authorization: this.authHeader() },
      timeoutMs: 6000,
      maxRetries: 1,
    });
    if (!res.ok || !res.data?.id) {
      return { ok: false, status: 'ERROR', message: res.ok ? 'Invalid payment payload.' : res.message };
    }
    return { ok: true, payment: res.data };
  }

  async capturePayment(params: {
    paymentId: string;
    amountPaise: number;
    currency: 'INR';
  }): Promise<
    | { ok: true; payment: { id: string; status: string; amount: number; currency: string; method?: string } }
    | { ok: false; status: 'NOT_CONFIGURED' | 'ERROR'; message: string }
  > {
    if (!this.isConfigured()) {
      return { ok: false, status: 'NOT_CONFIGURED', message: 'Razorpay is not configured on the server.' };
    }
    const res = await safeProviderFetch<{
      id: string;
      status: string;
      amount: number;
      currency: string;
      method?: string;
    }>(`${RAZORPAY_BASE_URL}/payments/${encodeURIComponent(params.paymentId)}/capture`, {
      method: 'POST',
      headers: { Authorization: this.authHeader() },
      timeoutMs: 8000,
      maxRetries: 0,
      body: { amount: params.amountPaise, currency: params.currency },
    });
    if (!res.ok || !res.data?.id) {
      return { ok: false, status: 'ERROR', message: res.ok ? 'Invalid capture response.' : res.message };
    }
    return { ok: true, payment: res.data };
  }

  async fetchOrderPayments(orderId: string): Promise<
    | {
        ok: true;
        items: Array<{
          id: string;
          status: string;
          amount: number;
          currency: string;
          method?: string;
          captured?: boolean;
          error_code?: string;
          error_description?: string;
        }>;
      }
    | { ok: false; status: 'NOT_CONFIGURED' | 'ERROR'; message: string }
  > {
    if (!this.isConfigured()) {
      return { ok: false, status: 'NOT_CONFIGURED', message: 'Razorpay is not configured on the server.' };
    }
    const res = await safeProviderFetch<{
      items?: Array<{
        id: string;
        status: string;
        amount: number;
        currency: string;
        method?: string;
        captured?: boolean;
        error_code?: string;
        error_description?: string;
      }>;
    }>(`${RAZORPAY_BASE_URL}/orders/${encodeURIComponent(orderId)}/payments`, {
      method: 'GET',
      headers: { Authorization: this.authHeader() },
      timeoutMs: 6000,
      maxRetries: 1,
    });
    if (!res.ok) {
      return { ok: false, status: 'ERROR', message: res.message };
    }
    return { ok: true, items: res.data?.items ?? [] };
  }

  async createRefund(params: {
    paymentId: string;
    amountPaise: number;
    receipt?: string;
    speed?: 'normal' | 'optimum';
    notes?: Record<string, string>;
  }): Promise<
    | { ok: true; refundId: string; status: string; amountPaise: number }
    | { ok: false; status: 'NOT_CONFIGURED' | 'ERROR'; message: string }
  > {
    if (!this.isConfigured()) {
      return { ok: false, status: 'NOT_CONFIGURED', message: 'Razorpay is not configured on the server.' };
    }
    const res = await safeProviderFetch<{ id?: string; status?: string; amount?: number }>(
      `${RAZORPAY_BASE_URL}/payments/${encodeURIComponent(params.paymentId)}/refund`,
      {
        method: 'POST',
        headers: { Authorization: this.authHeader() },
        timeoutMs: 8000,
        maxRetries: 0,
        body: {
          amount: params.amountPaise,
          ...(params.receipt ? { receipt: params.receipt.slice(0, 40) } : {}),
          ...(params.speed ? { speed: params.speed } : {}),
          ...(params.notes ? { notes: params.notes } : {}),
        },
      }
    );
    if (!res.ok || !res.data?.id) {
      return { ok: false, status: 'ERROR', message: res.ok ? 'Invalid refund response.' : res.message };
    }
    return {
      ok: true,
      refundId: res.data.id,
      status: res.data.status ?? 'pending',
      amountPaise: typeof res.data.amount === 'number' ? res.data.amount : params.amountPaise,
    };
  }

  async fetchRefund(refundId: string): Promise<
    | { ok: true; refund: { id: string; payment_id: string; amount: number; status: string; currency: string } }
    | { ok: false; status: 'NOT_CONFIGURED' | 'ERROR'; message: string }
  > {
    if (!this.isConfigured()) {
      return { ok: false, status: 'NOT_CONFIGURED', message: 'Razorpay is not configured on the server.' };
    }
    const res = await safeProviderFetch<{
      id: string;
      payment_id: string;
      amount: number;
      status: string;
      currency: string;
    }>(`${RAZORPAY_BASE_URL}/refunds/${encodeURIComponent(refundId)}`, {
      method: 'GET',
      headers: { Authorization: this.authHeader() },
      timeoutMs: 6000,
      maxRetries: 1,
    });
    if (!res.ok || !res.data?.id) {
      return { ok: false, status: 'ERROR', message: res.ok ? 'Invalid refund payload.' : res.message };
    }
    return { ok: true, refund: res.data };
  }
}

export const razorpayAdapter = new RazorpayPaymentsAdapter();
