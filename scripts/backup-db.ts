import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';
import dotenv from 'dotenv';

dotenv.config();

const BACKUP_ROOT = path.resolve(process.cwd(), '.backups');

async function main() {
  const host = process.env['SQL_HOST'];
  const database = process.env['SQL_DB_NAME'];
  const user = process.env['SQL_USER'];
  const password = process.env['SQL_PASSWORD'];
  const port = Number(process.env['SQL_PORT'] ?? 5432);

  if (!host || !database || !user || !password) {
    throw new Error('Missing SQL_* environment variables required for logical backup.');
  }

  fs.mkdirSync(BACKUP_ROOT, { recursive: true, mode: 0o700 });

  const pool = new pg.Pool({
    host,
    database,
    user,
    password,
    port,
    connectionTimeoutMillis: 8000,
  });

  const client = await pool.connect();
  try {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const outFile = path.join(BACKUP_ROOT, `yatra-backup-${timestamp}.json`);

    const tablesRes = await client.query<{ tablename: string }>(
      `SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename`
    );

    const schemaMeta = await client.query(
      `SELECT table_name, column_name, data_type, is_nullable, column_default
       FROM information_schema.columns
       WHERE table_schema = 'public'
       ORDER BY table_name, ordinal_position`
    );

    const extensionsRes = await client.query(
      `SELECT extname, extversion FROM pg_extension ORDER BY extname`
    );

    const tableData: Record<string, unknown[]> = {};
    const rowCounts: Record<string, number> = {};
    let totalRows = 0;

    for (const { tablename } of tablesRes.rows) {
      // Safe identifier quoting for table name sourced from pg_tables catalog
      const quoted = `"${tablename.replace(/"/g, '""')}"`;
      const res = await client.query(`SELECT * FROM public.${quoted}`);
      rowCounts[tablename] = res.rowCount ?? 0;
      totalRows += res.rowCount ?? 0;
      if (res.rows.length > 0) {
        tableData[tablename] = res.rows;
      }
    }

    const payload = {
      createdAt: new Date().toISOString(),
      database,
      tableCount: tablesRes.rows.length,
      totalRows,
      extensions: extensionsRes.rows,
      rowCounts,
      schemaColumnsCount: schemaMeta.rowCount ?? 0,
      schemaColumns: schemaMeta.rows,
      nonEmptyTables: tableData,
    };

    fs.writeFileSync(outFile, JSON.stringify(payload, null, 2), { encoding: 'utf8', mode: 0o600 });
    const sizeBytes = fs.statSync(outFile).size;
    console.log(
      JSON.stringify(
        {
          ok: true,
          backupFile: path.relative(process.cwd(), outFile),
          tableCount: tablesRes.rows.length,
          nonEmptyTableCount: Object.keys(tableData).length,
          totalRows,
          sizeBytes,
        },
        null,
        2
      )
    );
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((err) => {
  console.error('Backup failed:', err instanceof Error ? err.message : String(err));
  process.exit(1);
});
