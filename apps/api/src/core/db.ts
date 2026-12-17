/**
 * Database connections. Normally plain TCP (pg). Some shared hosts block outbound
 * port 5432, so with DB_WEBSOCKET=true we reach Neon over WebSockets on port 443.
 */
import { PrismaNeon } from '@prisma/adapter-neon';
import { PrismaPg } from '@prisma/adapter-pg';
import { Client as NeonClient, neonConfig } from '@neondatabase/serverless';
import pg from 'pg';

export const useWebSocket = () => process.env.DB_WEBSOCKET === 'true';

/** TLS comes from the secure WebSocket itself, so drop the Postgres-level SSL settings. */
function wsConnectionString(url: string) {
  const u = new URL(url);
  for (const k of ['sslmode', 'channel_binding', 'uselibpqcompat']) u.searchParams.delete(k);
  return u.toString();
}

function setupWebSocket() {
  neonConfig.webSocketConstructor = globalThis.WebSocket;
  // Test hook: a local WebSocket-to-TCP proxy instead of Neon's own endpoint.
  const proxy = process.env.DB_WS_PROXY;
  if (proxy) {
    neonConfig.wsProxy = (host, port) => `${proxy}?address=${host}:${port}`;
    neonConfig.useSecureWebSocket = false;
    neonConfig.pipelineConnect = false;
  }
}

export function prismaAdapter(url: string) {
  if (!useWebSocket()) return new PrismaPg({ connectionString: url });
  setupWebSocket();
  return new PrismaNeon({ connectionString: wsConnectionString(url) });
}

/** A single SQL client with the pg API (connect / query / end). */
export function sqlClient(url: string): pg.Client {
  if (!useWebSocket()) return new pg.Client({ connectionString: url });
  setupWebSocket();
  return new NeonClient({ connectionString: wsConnectionString(url) }) as unknown as pg.Client;
}
