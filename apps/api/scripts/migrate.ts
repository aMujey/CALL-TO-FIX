/**
 * Applies prisma/migrations/* with plain SQL (pg, or Neon over WebSockets), recording them in Prisma's own
 * `_prisma_migrations` table so `prisma migrate deploy` stays compatible.
 * Used on hosts where the Prisma CLI's native schema engine cannot run (shared hosting).
 * Usage: node dist/scripts/migrate.js
 */
import { createHash, randomUUID } from 'node:crypto';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describeDbError, sqlClient, useWebSocket } from '../src/core/db.js';

const here = dirname(fileURLToPath(import.meta.url));
const candidates = [join(here, '../prisma/migrations'), join(here, '../../prisma/migrations')];
const dir = candidates.find((d) => existsSync(d));
if (!dir) throw new Error('prisma/migrations not found');

const client = sqlClient(process.env.DATABASE_URL!);
try {
  await client.connect();
} catch (e) {
  const via = useWebSocket() ? 'WebSocket (port 443)' : 'TCP';
  console.error(`Could not connect to the database via ${via}: ${describeDbError(e)}`);
  process.exit(1);
}
try {
  await client.query(`CREATE TABLE IF NOT EXISTS "_prisma_migrations" (
    "id" VARCHAR(36) PRIMARY KEY NOT NULL,
    "checksum" VARCHAR(64) NOT NULL,
    "finished_at" TIMESTAMPTZ,
    "migration_name" VARCHAR(255) NOT NULL,
    "logs" TEXT,
    "rolled_back_at" TIMESTAMPTZ,
    "started_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
    "applied_steps_count" INTEGER NOT NULL DEFAULT 0)`);
  // One migrator at a time, even if two app processes start together.
  await client.query('SELECT pg_advisory_lock(72707369)');
  const done = new Set((await client.query(`SELECT migration_name FROM "_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL`)).rows.map((r) => r.migration_name as string));
  const names = readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort();
  let applied = 0;
  for (const name of names) {
    if (done.has(name)) continue;
    const sql = readFileSync(join(dir, name, 'migration.sql'), 'utf8');
    const checksum = createHash('sha256').update(sql).digest('hex');
    const id = randomUUID();
    await client.query('BEGIN');
    try {
      await client.query(`INSERT INTO "_prisma_migrations" (id, checksum, migration_name, started_at) VALUES ($1, $2, $3, now())`, [id, checksum, name]);
      await client.query(sql);
      await client.query(`UPDATE "_prisma_migrations" SET finished_at = now(), applied_steps_count = 1 WHERE id = $1`, [id]);
      await client.query('COMMIT');
      applied++;
      console.log(`Applied migration ${name}`);
    } catch (e) {
      await client.query('ROLLBACK');
      throw new Error(`Migration ${name} failed: ${(e as Error).message}`);
    }
  }
  console.log(applied ? `${applied} migration(s) applied.` : 'Database is up to date.');
} finally {
  await client.end();
}
