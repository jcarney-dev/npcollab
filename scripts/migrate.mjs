// Database migration runner.
//
// Applies the numbered .sql files in drizzle/ that have not been applied yet,
// in filename order, each inside its own transaction, and records each one in
// the schema_migrations table. Stops at the first failure.
//
// We do not use `drizzle-kit migrate`: 0002 onwards are hand-written SQL and
// drizzle/meta stops at 0001.
//
// Usage:
//   DATABASE_URL=<direct connection string> node scripts/migrate.mjs
//   DATABASE_URL=<direct connection string> node scripts/migrate.mjs --dry-run
//
// --dry-run only reads: it prints what would be recorded or applied and
// changes nothing. In GitHub Actions it also writes pending=<count> to the
// step outputs ($GITHUB_OUTPUT), so later steps can be skipped when it is 0.
//
// DATABASE_URL must be a direct (non-pooled) Neon connection string, that is a
// host without "-pooler". It is read from the environment only, never from
// .env.local, so the runner cannot hit a database by accident.

import { Client } from '@neondatabase/serverless';
import { appendFileSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

// Every file up to and including this one was applied by hand before the
// runner existed. On the first run they are recorded as applied, not run.
export const BASELINE = '0015_auth_login_hardening.sql';

const MIGRATION_FILE = /^\d{4}_[a-z0-9_]+\.sql$/;

// Arbitrary constant for pg_advisory_xact_lock, so two runners never migrate
// the same database at once.
const LOCK_KEY = 8_412_001;

export function listMigrationFiles(dir) {
  const files = readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isFile() && e.name.endsWith('.sql'))
    .map((e) => e.name)
    .sort();

  const bad = files.filter((f) => !MIGRATION_FILE.test(f));
  if (bad.length) {
    throw new Error(
      `Migration file names must look like 0016_short_name.sql (lower case): ${bad.join(', ')}`,
    );
  }

  const seen = new Map();
  for (const f of files) {
    const n = f.slice(0, 4);
    if (seen.has(n)) {
      throw new Error(`Two migrations share the number ${n}: ${seen.get(n)} and ${f}. Renumber one.`);
    }
    seen.set(n, f);
  }

  if (!files.includes(BASELINE)) {
    throw new Error(`Baseline migration ${BASELINE} is missing from ${dir}.`);
  }
  return files;
}

async function tableExists(client, name) {
  const { rows } = await client.query('SELECT to_regclass($1) IS NOT NULL AS ok', [`public.${name}`]);
  return rows[0].ok;
}

// The baseline is only trusted if the last baseline migration is visibly in
// place. Otherwise recording 0000–0015 as applied would be a lie.
async function assertBaselineSchema(client) {
  const { rows } = await client.query(
    `SELECT
       to_regclass('public.auth_rate_events') IS NOT NULL AS has_table,
       EXISTS (
         SELECT 1 FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = 'magic_links' AND column_name = 'token_hash'
       ) AS has_column`,
  );
  if (!rows[0].has_table || !rows[0].has_column) {
    throw new Error(
      `This database does not look like it has ${BASELINE} applied ` +
        '(auth_rate_events table or magic_links.token_hash column missing). ' +
        'Refusing to record the baseline. Apply the earlier migrations by hand first.',
    );
  }
}

async function appliedSet(client) {
  const { rows } = await client.query('SELECT filename FROM schema_migrations');
  return new Set(rows.map((r) => r.filename));
}

function pendingFiles(files, applied) {
  const pending = files.filter((f) => !applied.has(f));
  const lastApplied = files.filter((f) => applied.has(f)).at(-1);
  const outOfOrder = lastApplied ? pending.filter((f) => f < lastApplied) : [];
  if (outOfOrder.length) {
    throw new Error(
      `Unapplied migration(s) sort before the latest applied one (${lastApplied}): ` +
        `${outOfOrder.join(', ')}. Renumber them after ${lastApplied}.`,
    );
  }
  return pending;
}

async function rollbackQuietly(client) {
  try {
    await client.query('ROLLBACK');
  } catch {
    // The connection may already be gone; the transaction is void either way.
  }
}

/**
 * Runs the migrations in `dir` on a connected client (anything with
 * node-postgres's query() API). Returns { baselined, applied, pending }:
 * pending is only filled in by a dry run.
 */
export async function runMigrations(client, { dir, dryRun = false, log = console.log }) {
  const files = listMigrationFiles(dir);
  const baselineFiles = files.filter((f) => f <= BASELINE);

  if (dryRun) {
    let applied;
    if (await tableExists(client, 'schema_migrations')) {
      applied = await appliedSet(client);
    } else {
      await assertBaselineSchema(client);
      log(`schema_migrations does not exist. The first run will record ${baselineFiles.length} files as already applied (up to ${BASELINE}).`);
      applied = new Set(baselineFiles);
    }
    const pending = pendingFiles(files, applied);
    log(pending.length ? `Would apply:\n  ${pending.join('\n  ')}` : 'Nothing to apply.');
    return { baselined: [], applied: [], pending };
  }

  // 1. Create the table and record the baseline in one transaction, so a crash
  //    can never leave an empty table that would make 0000–0015 run again.
  let baselined = [];
  await client.query('BEGIN');
  try {
    await client.query('SELECT pg_advisory_xact_lock($1)', [LOCK_KEY]);
    if (!(await tableExists(client, 'schema_migrations'))) {
      await assertBaselineSchema(client);
      await client.query(
        `CREATE TABLE schema_migrations (
           filename   text PRIMARY KEY,
           applied_at timestamp NOT NULL DEFAULT now()
         )`,
      );
      await client.query(
        'INSERT INTO schema_migrations (filename) SELECT unnest($1::text[])',
        [baselineFiles],
      );
      baselined = baselineFiles;
    }
    await client.query('COMMIT');
  } catch (err) {
    await rollbackQuietly(client);
    throw err;
  }
  if (baselined.length) {
    log(`Created schema_migrations and recorded ${baselined.length} existing files as already applied (not run):`);
    log(`  ${baselined.join('\n  ')}`);
  }

  // 2. Apply each pending file in its own transaction. The list is re-checked
  //    under the lock, in case another runner got there first.
  const pending = pendingFiles(files, await appliedSet(client));
  const applied = [];
  for (const file of pending) {
    const sql = readFileSync(path.join(dir, file), 'utf8');
    await client.query('BEGIN');
    try {
      await client.query('SELECT pg_advisory_xact_lock($1)', [LOCK_KEY]);
      const { rows } = await client.query('SELECT 1 FROM schema_migrations WHERE filename = $1', [file]);
      if (rows.length) {
        await client.query('ROLLBACK');
        log(`Skipped ${file} (applied by another run).`);
        continue;
      }
      // No parameters, so this goes over the simple query protocol and a file
      // may hold several statements.
      await client.query(sql);
      await client.query('INSERT INTO schema_migrations (filename) VALUES ($1)', [file]);
      await client.query('COMMIT');
    } catch (err) {
      await rollbackQuietly(client);
      const e = new Error(
        `Migration ${file} failed and was rolled back: ${err.message}` +
          (applied.length ? `\nApplied before the failure: ${applied.join(', ')}` : '\nNothing was applied in this run.'),
      );
      e.cause = err;
      throw e;
    }
    applied.push(file);
    log(`Applied ${file}`);
  }

  log(applied.length ? `Done: applied ${applied.length} migration(s).` : 'Done: database is up to date, nothing to apply.');
  return { baselined, applied, pending: [] };
}

function describeTarget(url) {
  // Host and database only: never print credentials.
  return `${url.hostname}${url.pathname}`;
}

async function main() {
  const dryRun = process.argv.includes('--dry-run');
  const raw = (process.env.DATABASE_URL ?? '').trim();
  if (!raw) {
    throw new Error('DATABASE_URL is not set (in CI, check that the repository secret exists).');
  }

  let url;
  try {
    url = new URL(raw);
  } catch {
    throw new Error('DATABASE_URL is not a valid connection string.');
  }
  if (url.hostname.includes('-pooler')) {
    throw new Error(
      'DATABASE_URL uses the pooled host (-pooler). Use the direct connection string for migrations: the same URL with "-pooler" removed from the host.',
    );
  }

  const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'drizzle');
  log(`${dryRun ? 'Dry run against' : 'Migrating'} ${describeTarget(url)}`);

  const client = new Client({ connectionString: raw });
  await client.connect();
  try {
    const result = await runMigrations(client, { dir, dryRun });
    if (dryRun && process.env.GITHUB_OUTPUT) {
      appendFileSync(process.env.GITHUB_OUTPUT, `pending=${result.pending.length}\n`);
    }
  } finally {
    await client.end();
  }
}

function log(msg) {
  console.log(msg);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(`\nMigration stopped: ${err.message}`);
    process.exit(1);
  });
}
