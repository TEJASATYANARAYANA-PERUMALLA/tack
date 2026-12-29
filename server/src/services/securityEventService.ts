import { desc, eq, gte, sql } from 'drizzle-orm';
import { db, pool } from '../../../src/db/index.ts';
import {
  apiProviderStatus,
  bookings,
  paymentEvents,
  payments,
  privacyRequests,
  securityEvents,
  supportTickets,
  users,
} from '../../../src/db/schema.ts';
import { hashIpForAudit, sanitizeSecurityMetadata } from '../security/rbac.ts';
import { getProviderRegistry } from '../providers/index.ts';
import { env } from '../config/env.ts';

export type SecurityEventType =
  | 'AUTH_FAILURE'
  | 'AUTHZ_DENIED'
  | 'RATE_LIMIT_HIT'
  | 'WEBHOOK_SIGNATURE_FAILED'
  | 'WEBHOOK_REPLAY_IGNORED'
  | 'PAYMENT_AMOUNT_MISMATCH'
  | 'ROLE_CHANGED'
  | 'UPLOAD_REJECTED'
  | 'DATA_EXPORT'
  | 'DELETION_REQUESTED'
  | 'SUSPENDED_ACCOUNT_BLOCKED'
  | 'SESSION_REVOKED'
  | 'AI_PROMPT_INJECTION_BLOCKED'
  | 'AI_INPUT_REDACTED';

export async function recordSecurityEvent(params: {
  eventType: SecurityEventType;
  severity?: 'INFO' | 'WARN' | 'CRITICAL';
  actorUserId?: string | null;
  ip?: string | null;
  routePath?: string;
  outcome?: 'allowed' | 'blocked' | 'error';
  metadata?: Record<string, unknown>;
}): Promise<void> {
  try {
    await db.insert(securityEvents).values({
      eventType: params.eventType,
      severity: params.severity ?? 'INFO',
      actorUserId: params.actorUserId ?? null,
      ipHash: hashIpForAudit(params.ip),
      routePath: (params.routePath ?? '').slice(0, 160),
      outcome: params.outcome ?? 'blocked',
      safeMetadata: sanitizeSecurityMetadata(params.metadata),
    });
  } catch {
    // Non-blocking: security telemetry must never crash the primary request
  }
}

export async function getSecurityDashboardSnapshot() {
  const started = Date.now();
  let dbHealthy = false;
  let dbLatencyMs = 0;
  let tableCount = 0;
  let rlsEnabledTables = 0;
  let fkCount = 0;
  let indexCount = 0;
  let pgVersion = 'unknown';

  try {
    const [pingRes, metaRes] = await Promise.all([
      pool.query('SELECT version() AS ver'),
      pool.query(`
        SELECT
          (SELECT COUNT(*)::int FROM information_schema.tables WHERE table_schema = 'public') AS table_count,
          (SELECT COUNT(*)::int FROM pg_tables WHERE schemaname = 'public' AND rowsecurity = true) AS rls_count,
          (SELECT COUNT(*)::int FROM information_schema.table_constraints WHERE constraint_schema = 'public' AND constraint_type = 'FOREIGN KEY') AS fk_count,
          (SELECT COUNT(*)::int FROM pg_indexes WHERE schemaname = 'public') AS idx_count
      `),
    ]);
    dbHealthy = true;
    dbLatencyMs = Date.now() - started;
    pgVersion = String(pingRes.rows[0]?.ver ?? 'unknown').split(',')[0];
    tableCount = Number(metaRes.rows[0]?.table_count ?? 0);
    rlsEnabledTables = Number(metaRes.rows[0]?.rls_count ?? 0);
    fkCount = Number(metaRes.rows[0]?.fk_count ?? 0);
    indexCount = Number(metaRes.rows[0]?.idx_count ?? 0);
  } catch {
    dbHealthy = false;
    dbLatencyMs = Date.now() - started;
  }

  const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000);

  const [
    eventCounts24h,
    recentEvents,
    userCountRow,
    bookingCountRow,
    paymentStats,
    webhookStats,
    openTicketsRow,
    pendingPrivacyRow,
    mediaProviders,
  ] = await Promise.all([
    db
      .select({
        eventType: securityEvents.eventType,
        count: sql<number>`count(*)::int`,
      })
      .from(securityEvents)
      .where(gte(securityEvents.createdAt, since24h))
      .groupBy(securityEvents.eventType)
      .catch(() => []),
    db
      .select({
        id: securityEvents.id,
        eventType: securityEvents.eventType,
        severity: securityEvents.severity,
        routePath: securityEvents.routePath,
        outcome: securityEvents.outcome,
        safeMetadata: securityEvents.safeMetadata,
        createdAt: securityEvents.createdAt,
      })
      .from(securityEvents)
      .orderBy(desc(securityEvents.createdAt))
      .limit(40)
      .catch(() => []),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(users)
      .catch(() => [{ count: 0 }]),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(bookings)
      .catch(() => [{ count: 0 }]),
    db
      .select({
        status: payments.status,
        count: sql<number>`count(*)::int`,
        verifiedCount: sql<number>`sum(case when ${payments.signatureVerified} then 1 else 0 end)::int`,
      })
      .from(payments)
      .groupBy(payments.status)
      .catch(() => []),
    db
      .select({
        processingStatus: paymentEvents.processingStatus,
        count: sql<number>`count(*)::int`,
      })
      .from(paymentEvents)
      .groupBy(paymentEvents.processingStatus)
      .catch(() => []),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(supportTickets)
      .where(eq(supportTickets.status, 'Open'))
      .catch(() => [{ count: 0 }]),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(privacyRequests)
      .where(eq(privacyRequests.status, 'PENDING'))
      .catch(() => [{ count: 0 }]),
    db
      .select({
        providerCode: apiProviderStatus.providerCode,
        providerName: apiProviderStatus.providerName,
        category: apiProviderStatus.category,
        status: apiProviderStatus.status,
        lastCheckedAt: apiProviderStatus.lastCheckedAt,
      })
      .from(apiProviderStatus)
      .catch(() => []),
  ]);

  const countMap = new Map(eventCounts24h.map((r) => [r.eventType, r.count]));

  const secretPresence = {
    GEMINI_API_KEY: Boolean(env.geminiApiKey),
    YOUTUBE_API_KEY: Boolean(env.providers.youtubeApiKey),
    GOOGLE_MAPS_SERVER_KEY: Boolean(env.providers.googleMapsApiKey),
    GOOGLE_MAPS_BROWSER_KEY: Boolean(env.providers.googleMapsBrowserKey),
    DUFFEL_API_KEY: Boolean(env.providers.duffelApiKey),
    AMADEUS_CLIENT_SECRET: Boolean(env.providers.amadeusClientSecret),
    RAZORPAY_KEY_ID: Boolean(env.providers.razorpayKeyId),
    RAZORPAY_KEY_SECRET: Boolean(env.providers.razorpayKeySecret),
    RAZORPAY_WEBHOOK_SECRET: Boolean(env.providers.razorpayWebhookSecret),
    SQL_HOST: Boolean(process.env['SQL_HOST']),
    ADMIN_EMAILS: env.adminEmails.size > 0,
    ALLOWED_ORIGINS: env.allowedOrigins.length > 0,
  };

  return {
    checkedAt: new Date().toISOString(),
    database: {
      healthy: dbHealthy,
      latencyMs: dbLatencyMs,
      engine: pgVersion,
      tableCount,
      foreignKeyCount: fkCount,
      indexCount,
      rlsEnabledTables,
      backupStatus: 'MANAGED_CLOUD_SQL_RUNBOOK_AVAILABLE',
      backupNote:
        'Cloud SQL automated backup/PITR status must be verified in Google Cloud Console; see BACKUP_AND_RECOVERY.md.',
    },
    authAndSecurity24h: {
      failedAuthCount: countMap.get('AUTH_FAILURE') ?? 0,
      permissionDeniedCount: countMap.get('AUTHZ_DENIED') ?? 0,
      rateLimitHits: countMap.get('RATE_LIMIT_HIT') ?? 0,
      webhookSignatureFailures: countMap.get('WEBHOOK_SIGNATURE_FAILED') ?? 0,
      webhookReplaysIgnored: countMap.get('WEBHOOK_REPLAY_IGNORED') ?? 0,
      paymentAmountMismatches: countMap.get('PAYMENT_AMOUNT_MISMATCH') ?? 0,
      uploadRejections: countMap.get('UPLOAD_REJECTED') ?? 0,
    },
    totals: {
      users: userCountRow[0]?.count ?? 0,
      bookings: bookingCountRow[0]?.count ?? 0,
      openTickets: openTicketsRow[0]?.count ?? 0,
      pendingPrivacyRequests: pendingPrivacyRow[0]?.count ?? 0,
    },
    payments: {
      byStatus: paymentStats,
      webhookEvents: webhookStats,
    },
    providers: getProviderRegistry(),
    mediaProviders,
    secretPresence,
    recentSecurityEvents: recentEvents,
  };
}
