/**
 * Applies prisma/migrations/* with plain SQL, recording them in Prisma's own
 * `_prisma_migrations` table so `prisma migrate deploy` stays compatible.
 * Used on hosts where the Prisma CLI's native schema engine cannot run (shared hosting).
 * Usage: node dist/scripts/migrate.js
 */
import { createHash, randomUUID } from 'node:crypto';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describeDbError, sqlConnection } from '../src/core/db.js';

const here = dirname(fileURLToPath(import.meta.url));
const candidates = [join(here, '../prisma/migrations'), join(here, '../../prisma/migrations')];
const dir = candidates.find((d) => existsSync(d));
if (!dir) throw new Error('prisma/migrations not found');

let conn: Awaited<ReturnType<typeof sqlConnection>>;
try {
  conn = await sqlConnection(process.env.DATABASE_URL!);
} catch (e) {
  console.error(`Could not connect to the database: ${describeDbError(e)}`);
  process.exit(1);
}
try {
  await conn.query(`CREATE TABLE IF NOT EXISTS \`_prisma_migrations\` (
    \`id\` VARCHAR(36) PRIMARY KEY NOT NULL,
    \`checksum\` VARCHAR(64) NOT NULL,
    \`finished_at\` DATETIME(3) NULL,
    \`migration_name\` VARCHAR(255) NOT NULL,
    \`logs\` TEXT NULL,
    \`rolled_back_at\` DATETIME(3) NULL,
    \`started_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    \`applied_steps_count\` INTEGER UNSIGNED NOT NULL DEFAULT 0
  ) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  // One migrator at a time, even if two app processes start together.
  const [lock] = await conn.query("SELECT GET_LOCK('ctf_migrate', 120) AS ok");
  if (Number(lock.ok) !== 1) throw new Error('Another migration is running; try again shortly');
  const rows = await conn.query('SELECT migration_name FROM `_prisma_migrations` WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL');
  const done = new Set(rows.map((r: { migration_name: string }) => r.migration_name));
  const names = readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort();
  let applied = 0;
  for (const name of names) {
    if (done.has(name)) continue;
    const sql = readFileSync(join(dir, name, 'migration.sql'), 'utf8');
    const checksum = createHash('sha256').update(sql).digest('hex');
    const id = randomUUID();
    // MySQL commits each CREATE/ALTER on its own, so a failed migration is recorded and must be fixed by hand.
    await conn.query('INSERT INTO `_prisma_migrations` (id, checksum, migration_name, started_at) VALUES (?, ?, ?, UTC_TIMESTAMP(3))', [id, checksum, name]);
    try {
      await conn.query(sql);
    } catch (e) {
      await conn.query('UPDATE `_prisma_migrations` SET logs = ? WHERE id = ?', [String((e as Error).message), id]);
      throw new Error(`Migration ${name} failed: ${(e as Error).message}`);
    }
    await conn.query('UPDATE `_prisma_migrations` SET finished_at = UTC_TIMESTAMP(3), applied_steps_count = 1 WHERE id = ?', [id]);
    applied++;
    console.log(`Applied migration ${name}`);
  }
  console.log(applied ? `${applied} migration(s) applied.` : 'Database is up to date.');
} finally {
  await conn.end();
}
