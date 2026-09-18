import pg from 'pg';
import { config } from './config.js';

const { Pool } = pg;

export const db = new Pool({
  ...(config.DATABASE_URL
    ? { connectionString: config.DATABASE_URL }
    : {
        host: config.DB_HOST,
        port: config.DB_PORT,
        database: config.DB_NAME,
        user: config.DB_USER,
        password: config.DB_PASSWORD,
      }),
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 10_000,
});

export async function migrateDatabase(): Promise<void> {
  await db.query('CREATE EXTENSION IF NOT EXISTS pgcrypto');
  await db.query(`
    CREATE TABLE IF NOT EXISTS admin_users (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      username text NOT NULL,
      password_hash text NOT NULL,
      role text NOT NULL CHECK (role IN ('owner', 'admin')),
      is_active boolean NOT NULL DEFAULT true,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      last_login_at timestamptz
    );
    CREATE UNIQUE INDEX IF NOT EXISTS admin_users_username_lower_idx
      ON admin_users (lower(username));

    CREATE TABLE IF NOT EXISTS admin_sessions (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id uuid NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
      token_hash char(64) NOT NULL UNIQUE,
      csrf_token char(64) NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now(),
      last_seen_at timestamptz NOT NULL DEFAULT now(),
      expires_at timestamptz NOT NULL,
      ip_address text,
      user_agent text
    );
    CREATE INDEX IF NOT EXISTS admin_sessions_user_id_idx ON admin_sessions (user_id);
    CREATE INDEX IF NOT EXISTS admin_sessions_expires_at_idx ON admin_sessions (expires_at);

    CREATE TABLE IF NOT EXISTS catalog_uploads (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      original_name text NOT NULL,
      storage_path text NOT NULL,
      file_size bigint NOT NULL,
      status text NOT NULL CHECK (status IN ('validated', 'rejected', 'publishing', 'published', 'failed')),
      product_count integer,
      category_count integer,
      summary jsonb,
      error_message text,
      created_by uuid NOT NULL REFERENCES admin_users(id),
      created_at timestamptz NOT NULL DEFAULT now(),
      published_at timestamptz,
      release_path text
    );
    CREATE INDEX IF NOT EXISTS catalog_uploads_created_at_idx ON catalog_uploads (created_at DESC);

    CREATE TABLE IF NOT EXISTS audit_log (
      id bigserial PRIMARY KEY,
      actor_id uuid REFERENCES admin_users(id) ON DELETE SET NULL,
      action text NOT NULL,
      target_type text,
      target_id text,
      metadata jsonb,
      ip_address text,
      created_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE INDEX IF NOT EXISTS audit_log_created_at_idx ON audit_log (created_at DESC);
  `);

  await db.query('DELETE FROM admin_sessions WHERE expires_at <= now()');
}

export async function audit(input: {
  actorId?: string | null;
  action: string;
  targetType?: string;
  targetId?: string;
  metadata?: Record<string, unknown>;
  ipAddress?: string;
}): Promise<void> {
  await db.query(
    `INSERT INTO audit_log (actor_id, action, target_type, target_id, metadata, ip_address)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [
      input.actorId ?? null,
      input.action,
      input.targetType ?? null,
      input.targetId ?? null,
      input.metadata ? JSON.stringify(input.metadata) : null,
      input.ipAddress ?? null,
    ],
  );
}

export async function closeDatabase(): Promise<void> {
  await db.end();
}
