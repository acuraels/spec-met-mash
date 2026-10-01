import { basename, resolve } from 'node:path';
import { z } from 'zod';

const booleanValue = z.string().optional().transform((value) => value !== 'false');

const environmentSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  HOST: z.string().default('0.0.0.0'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  DATABASE_URL: z.string().min(1).optional(),
  DB_HOST: z.string().default('localhost'),
  DB_PORT: z.coerce.number().int().min(1).max(65535).default(5432),
  DB_NAME: z.string().default('specmetmash'),
  DB_USER: z.string().default('specmetmash'),
  DB_PASSWORD: z.string().default('specmetmash'),
  SITE_URL: z.string().url().default('https://smetmash.ru'),
  BASE_PATH: z.string().default('/'),
  COOKIE_SECURE: booleanValue,
  SESSION_TTL_HOURS: z.coerce.number().int().min(1).max(168).default(12),
  UPLOAD_MAX_BYTES: z.coerce.number().int().min(1024).max(50 * 1024 * 1024).default(10 * 1024 * 1024),
  UPLOAD_DIR: z.string().default('/srv/uploads'),
  SITE_ROOT: z.string().default('/srv/site'),
  APP_ROOT: z.string().optional(),
  PRICE_FILE: z.string().default('price-current.xlsx'),
});

const parsed = environmentSchema.parse(process.env);
const inferredRoot = basename(process.cwd()) === 'backend'
  ? resolve(process.cwd(), '..')
  : process.cwd();

export const config = {
  ...parsed,
  APP_ROOT: parsed.APP_ROOT ? resolve(parsed.APP_ROOT) : inferredRoot,
  isProduction: parsed.NODE_ENV === 'production',
  cookieName: parsed.COOKIE_SECURE ? '__Host-smm_session' : 'smm_session',
} as const;
