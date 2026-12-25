import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { config } from '../config/env';
import * as schema from './schema';

export type DbClient = NodePgDatabase<typeof schema>;

let rwPool: Pool | null = null;
let roPool: Pool | null = null;
let rwClient: DbClient | null = null;
let roClient: DbClient | null = null;

function createPool(pgConfig: typeof config.pgRw): Pool {
  return new Pool({
    host: pgConfig.host,
    port: pgConfig.port,
    user: pgConfig.user,
    password: pgConfig.password,
    database: pgConfig.database,
    ssl: pgConfig.ssl ? { rejectUnauthorized: false } : false,
    max: pgConfig.poolMax,
    idleTimeoutMillis: pgConfig.idleTimeout * 1000,
    connectionTimeoutMillis: pgConfig.connectTimeout * 1000
  });
}

export function isDatabaseConfigured(): boolean {
  return Boolean(config.pgRw.host && config.pgRw.database && config.pgRw.user);
}

export function getDbRw(): DbClient | null {
  if (!isDatabaseConfigured()) return null;
  if (!rwClient) {
    rwPool = createPool(config.pgRw);
    rwClient = drizzle(rwPool, { schema });
  }
  return rwClient;
}

export function getDbRo(): DbClient | null {
  if (!config.pgRo.host || !config.pgRo.database || !config.pgRo.user) return null;
  if (!roClient) {
    roPool = createPool(config.pgRo);
    roClient = drizzle(roPool, { schema });
  }
  return roClient;
}

export async function closeDbPools(): Promise<void> {
  await Promise.all([rwPool?.end(), roPool?.end()]);
  rwPool = null;
  roPool = null;
  rwClient = null;
  roClient = null;
}
