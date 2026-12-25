import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const currentDir = dirname(fileURLToPath(import.meta.url));
const envCandidates = [
  resolve(process.cwd(), '.env'),
  resolve(currentDir, '../../.env')
];
const envFilePath = envCandidates.find((candidate) => existsSync(candidate));
if (envFilePath && typeof process.loadEnvFile === 'function') {
  process.loadEnvFile(envFilePath);
}

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4010),
  PG_RW_NAME: z.string().optional(),
  PG_RW_HOST: z.string().optional(),
  PG_RW_USER: z.string().optional(),
  PG_RW_PASS: z.string().optional(),
  PG_RW_PORT: z.coerce.number().int().positive().default(5432),
  PG_RW_SSL: z.string().default('false'),
  PG_RW_POOL_MIN: z.coerce.number().int().min(0).default(2),
  PG_RW_POOL_MAX: z.coerce.number().int().positive().default(10),
  PG_RW_IDLE_TIMEOUT: z.coerce.number().int().positive().default(20),
  PG_RW_CONNECT_TIMEOUT: z.coerce.number().int().positive().default(10),
  PG_RO_NAME: z.string().optional(),
  PG_RO_HOST: z.string().optional(),
  PG_RO_USER: z.string().optional(),
  PG_RO_PASS: z.string().optional(),
  PG_RO_PORT: z.coerce.number().int().positive().default(5432),
  PG_RO_SSL: z.string().default('false'),
  PG_RO_POOL_MIN: z.coerce.number().int().min(0).default(2),
  PG_RO_POOL_MAX: z.coerce.number().int().positive().default(15),
  PG_RO_IDLE_TIMEOUT: z.coerce.number().int().positive().default(20),
  PG_RO_CONNECT_TIMEOUT: z.coerce.number().int().positive().default(10),
  REDIS_URL: z.string().optional(),
  MAP_PROVIDER: z.enum(['google', 'mapbox', 'mock']).default('mock'),
  GOOGLE_MAPS_API_KEY: z.string().optional(),
  MAPBOX_ACCESS_TOKEN: z.string().optional(),
  GEMINI_API_KEY: z.string().optional(),
  GEMINI_MODEL: z.string().default('gemini-helium'),
  GEMINI_LIVE_MODEL: z.string().default('gemini-live-1'),
  GEMINI_TTS_MODEL: z.string().default('gemini-3.8-flash-lite-tts'),
  DEEPGRAM_API_KEY: z.string().optional(),
  VOICE_PIPELINE_MODE: z.enum(['modular', 'realtime']).default('modular')
});

export type AppEnv = z.infer<typeof EnvSchema>;

export const env: AppEnv = EnvSchema.parse(process.env);

export const config = {
  nodeEnv: env.NODE_ENV,
  port: env.PORT,
  pgRw: {
    database: env.PG_RW_NAME ?? '',
    host: env.PG_RW_HOST ?? '',
    user: env.PG_RW_USER ?? '',
    password: env.PG_RW_PASS ?? '',
    port: env.PG_RW_PORT,
    ssl: env.PG_RW_SSL === 'true',
    poolMin: env.PG_RW_POOL_MIN,
    poolMax: env.PG_RW_POOL_MAX,
    idleTimeout: env.PG_RW_IDLE_TIMEOUT,
    connectTimeout: env.PG_RW_CONNECT_TIMEOUT
  },
  pgRo: {
    database: env.PG_RO_NAME ?? env.PG_RW_NAME ?? '',
    host: env.PG_RO_HOST ?? env.PG_RW_HOST ?? '',
    user: env.PG_RO_USER ?? env.PG_RW_USER ?? '',
    password: env.PG_RO_PASS ?? env.PG_RW_PASS ?? '',
    port: env.PG_RO_PORT ?? env.PG_RW_PORT,
    ssl: (env.PG_RO_SSL ?? env.PG_RW_SSL) === 'true',
    poolMin: env.PG_RO_POOL_MIN,
    poolMax: env.PG_RO_POOL_MAX,
    idleTimeout: env.PG_RO_IDLE_TIMEOUT,
    connectTimeout: env.PG_RO_CONNECT_TIMEOUT
  }
} as const;
