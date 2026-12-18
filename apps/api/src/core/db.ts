/**
 * Database connections (MariaDB / MySQL).
 * DATABASE_URL looks like mysql://user:password@localhost:3306/dbname
 * Add ?socket=/var/lib/mysql/mysql.sock to connect through the server's local socket instead of TCP.
 */
import { PrismaMariaDb } from '@prisma/adapter-mariadb';
import * as mariadb from 'mariadb';

export function connectionConfig(url: string): mariadb.PoolConfig {
  const u = new URL(url);
  if (!/^(mysql|mariadb):$/.test(u.protocol)) throw new Error('DATABASE_URL must start with mysql://');
  const socketPath = u.searchParams.get('socket') ?? undefined;
  return {
    host: socketPath ? undefined : u.hostname || 'localhost',
    port: socketPath ? undefined : Number(u.port || 3306),
    socketPath,
    user: decodeURIComponent(u.username),
    password: decodeURIComponent(u.password),
    database: decodeURIComponent(u.pathname.replace(/^\//, '')),
    connectionLimit: Number(u.searchParams.get('connection_limit') ?? 5),
    // All timestamps are stored and read as UTC.
    timezone: 'Z',
    // READ COMMITTED matches PostgreSQL, which the locking code was written for.
    initSql: ["SET time_zone = '+00:00'", 'SET SESSION TRANSACTION ISOLATION LEVEL READ COMMITTED'],
  };
}

export function prismaAdapter(url: string) {
  return new PrismaMariaDb(connectionConfig(url));
}

/** A single connection for scripts (migrations). Allows multi-statement SQL files. */
export function sqlConnection(url: string) {
  return mariadb.createConnection({ ...connectionConfig(url), multipleStatements: true });
}

/** One readable line for connection errors. */
export function describeDbError(e: unknown): string {
  const err = e as { code?: string; message?: string };
  return [err?.code, err?.message ?? String(e)].filter(Boolean).join(' ');
}
