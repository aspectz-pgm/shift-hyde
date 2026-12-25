import { config } from './src/config/env';
import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  schema: './src/db/schema/index.ts',
  out: './drizzle',
  dialect: 'postgresql',
  dbCredentials: {
    host: config.pgRw.host,
    port: config.pgRw.port,
    user: config.pgRw.user,
    password: config.pgRw.password,
    database: config.pgRw.database,
    ssl: config.pgRw.ssl ? 'require' : false
  }
});
