import { createHash, randomBytes } from 'node:crypto';
import argon2 from 'argon2';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { config } from './config.js';
import { db } from './db.js';

export type AdminRole = 'owner' | 'admin';

export type AuthContext = {
  sessionId: string;
  csrfToken: string;
  user: {
    id: string;
    username: string;
    role: AdminRole;
  };
};

const passwordOptions = {
  type: argon2.argon2id,
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
} as const;

export function validatePassword(password: string): string | null {
  if (password.length < 15) return 'Пароль должен содержать не менее 15 символов.';
  if (password.length > 128) return 'Пароль не должен превышать 128 символов.';
  return null;
}

export async function hashPassword(password: string): Promise<string> {
  const error = validatePassword(password);
  if (error) throw new Error(error);
  return argon2.hash(password, passwordOptions);
}

export async function verifyPassword(hash: string, password: string): Promise<boolean> {
  if (password.length > 128) return false;
  try {
    return await argon2.verify(hash, password);
  } catch {
    return false;
  }
}

export async function createSession(
  userId: string,
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const token = randomToken();
  const csrfToken = randomToken();
  const expiresAt = new Date(Date.now() + config.SESSION_TTL_HOURS * 60 * 60 * 1000);
  await db.query(
    `INSERT INTO admin_sessions (user_id, token_hash, csrf_token, expires_at, ip_address, user_agent)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [userId, hashToken(token), csrfToken, expiresAt, request.ip, request.headers['user-agent'] ?? null],
  );
  reply.setCookie(config.cookieName, token, {
    path: '/',
    httpOnly: true,
    secure: config.COOKIE_SECURE,
    sameSite: 'strict',
    expires: expiresAt,
  });
}

export async function readSession(request: FastifyRequest): Promise<AuthContext | null> {
  const token = request.cookies[config.cookieName];
  if (!token) return null;

  const result = await db.query<{
    session_id: string;
    csrf_token: string;
    id: string;
    username: string;
    role: AdminRole;
  }>(
    `SELECT s.id AS session_id, s.csrf_token, u.id, u.username, u.role
       FROM admin_sessions s
       JOIN admin_users u ON u.id = s.user_id
      WHERE s.token_hash = $1 AND s.expires_at > now() AND u.is_active = true`,
    [hashToken(token)],
  );
  const row = result.rows[0];
  if (!row) return null;

  await db.query('UPDATE admin_sessions SET last_seen_at = now() WHERE id = $1', [row.session_id]);
  return {
    sessionId: row.session_id,
    csrfToken: row.csrf_token,
    user: { id: row.id, username: row.username, role: row.role },
  };
}

export async function destroySession(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  const token = request.cookies[config.cookieName];
  if (token) await db.query('DELETE FROM admin_sessions WHERE token_hash = $1', [hashToken(token)]);
  reply.clearCookie(config.cookieName, { path: '/' });
}

export function verifyCsrf(auth: AuthContext, value: unknown): boolean {
  return typeof value === 'string'
    && value.length === auth.csrfToken.length
    && timingSafeTextEqual(value, auth.csrfToken);
}

export function assertSameOrigin(request: FastifyRequest): boolean {
  const source = request.headers.origin ?? request.headers.referer;
  if (!source) return false;
  try {
    return new URL(source).origin === new URL(config.SITE_URL).origin;
  } catch {
    return false;
  }
}

function randomToken(): string {
  return randomBytes(32).toString('hex');
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function timingSafeTextEqual(left: string, right: string): boolean {
  const leftHash = createHash('sha256').update(left).digest();
  const rightHash = createHash('sha256').update(right).digest();
  return leftHash.equals(rightHash);
}
