import { sql } from 'drizzle-orm';
import { db } from './index.ts';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type DbTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * Executes a database unit of work inside a transaction with a transaction-local
 * PostgreSQL user identity (`app.current_user_id`).
 *
 * Uses `SET LOCAL` (is_local = true) so the identity is strictly confined to the
 * current transaction and automatically reset on COMMIT or ROLLBACK—preventing
 * security context leakage across pooled `pg.Pool` connections.
 */
export async function withRlsUserContext<T>(
  userId: string,
  fn: (tx: DbTransaction) => Promise<T>
): Promise<T> {
  if (!UUID_REGEX.test(userId)) {
    throw new Error('Invalid user UUID for transaction-scoped RLS context.');
  }
  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT set_config('app.current_user_id', ${userId}, true)`);
    await tx.execute(sql`SELECT set_config('app.bypass_scope', 'user', true)`);
    return fn(tx);
  });
}

/**
 * Explicitly marks a trusted backend/system transaction (e.g., webhook ingestion,
 * admin reports, public catalog seeding) when staged PostgreSQL RLS is enabled.
 * Never call with untrusted user input or pass client-supplied IDs.
 */
export async function withRlsSystemContext<T>(
  reason: 'admin' | 'webhook' | 'auth_sync' | 'system',
  fn: (tx: DbTransaction) => Promise<T>
): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT set_config('app.current_user_id', '', true)`);
    await tx.execute(sql`SELECT set_config('app.bypass_scope', ${reason}, true)`);
    return fn(tx);
  });
}
