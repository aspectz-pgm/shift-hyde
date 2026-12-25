import { Pool } from 'pg';
import { config } from '../config/env';

async function ensureDatabaseExists(): Promise<void> {
  const dbName = config.pgRw.database;
  if (!/^[a-zA-Z0-9_]+$/.test(dbName)) {
    throw new Error(`Invalid database name: ${dbName}`);
  }

  const adminPool = new Pool({
    host: config.pgRw.host,
    port: config.pgRw.port,
    user: config.pgRw.user,
    password: config.pgRw.password,
    database: 'postgres',
    ssl: config.pgRw.ssl ? { rejectUnauthorized: false } : false,
    max: 1,
    connectionTimeoutMillis: config.pgRw.connectTimeout * 1000
  });

  try {
    const check = await adminPool.query('SELECT 1 FROM pg_database WHERE datname = $1', [dbName]);
    if (check.rowCount === 0) {
      await adminPool.query(`CREATE DATABASE "${dbName}"`);
      console.log(`[shift-hyde-db] Created database "${dbName}".`);
    } else {
      console.log(`[shift-hyde-db] Database "${dbName}" already exists.`);
    }
  } finally {
    await adminPool.end();
  }
}

ensureDatabaseExists().catch((err) => {
  console.error('[shift-hyde-db] Failed to ensure database exists:', err);
  process.exitCode = 1;
});
