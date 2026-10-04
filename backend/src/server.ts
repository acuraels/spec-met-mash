import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, open, rm, stat } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { randomUUID } from 'node:crypto';
import Fastify, { type FastifyReply, type FastifyRequest } from 'fastify';
import cookie from '@fastify/cookie';
import formbody from '@fastify/formbody';
import helmet from '@fastify/helmet';
import multipart from '@fastify/multipart';
import rateLimit from '@fastify/rate-limit';
import { z } from 'zod';
import { parseExcelCatalog } from '@spec-met-mash/catalog';
import { PublicationInProgressError, publishCatalog, refreshPublishedCatalogIfRequired } from './catalog-publisher.js';
import { config } from './config.js';
import { audit, closeDatabase, db, migrateDatabase } from './db.js';
import {
  assertSameOrigin,
  createSession,
  destroySession,
  hashPassword,
  readSession,
  validatePassword,
  verifyCsrf,
  verifyPassword,
  type AuthContext,
} from './security.js';
import { dashboardPage, loginPage, profilePage, usersPage, type UploadRow, type UserRow } from './views.js';

const app = Fastify({
  logger: {
    level: config.isProduction ? 'info' : 'debug',
    redact: ['req.headers.cookie', 'req.headers.authorization'],
  },
  trustProxy: true,
  bodyLimit: config.UPLOAD_MAX_BYTES + 1024 * 1024,
});

await app.register(cookie);
await app.register(formbody);
await app.register(rateLimit, { global: false });
await app.register(multipart, {
  limits: { files: 1, fields: 5, fileSize: config.UPLOAD_MAX_BYTES },
});
await app.register(helmet, {
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", 'data:'],
      scriptSrc: ["'self'"],
      objectSrc: ["'none'"],
      baseUri: ["'self'"],
      formAction: ["'self'"],
      frameAncestors: ["'none'"],
    },
  },
  hsts: config.COOKIE_SECURE ? { maxAge: 31_536_000, includeSubDomains: true } : false,
});

app.addHook('onRequest', async (request, reply) => {
  if (request.url.startsWith('/admin')) {
    reply.header('Cache-Control', 'no-store, private');
    reply.header('X-Robots-Tag', 'noindex, nofollow, noarchive');
  }
});

app.addHook('preHandler', async (request, reply) => {
  if (request.method === 'POST' && request.url.startsWith('/admin') && !assertSameOrigin(request)) {
    return reply.code(403).type('text/plain').send('Недопустимый источник запроса.');
  }
});

app.get('/api/health', async (_request, reply) => {
  await db.query('SELECT 1');
  return reply.send({ status: 'ok' });
});

app.get('/admin', async (_request, reply) => reply.redirect('/admin/'));

app.get('/admin/login', async (request, reply) => {
  const auth = await readSession(request);
  if (auth) return reply.redirect('/admin/');
  const query = queryParams(request);
  return html(reply, loginPage({ notice: query.notice }));
});

app.post('/admin/login', {
  config: { rateLimit: { max: 5, timeWindow: '15 minutes' } },
}, async (request, reply) => {
  const result = loginSchema.safeParse(bodyRecord(request));
  if (!result.success) return html(reply.code(400), loginPage({ error: 'Неверный логин или пароль.' }));

  const userResult = await db.query<{
    id: string;
    username: string;
    password_hash: string;
    is_active: boolean;
  }>('SELECT id, username, password_hash, is_active FROM admin_users WHERE lower(username) = lower($1)', [result.data.username]);
  const user = userResult.rows[0];
  const passwordValid = user
    ? await verifyPassword(user.password_hash, result.data.password)
    : await verifyPassword(dummyPasswordHash, result.data.password);

  if (!user || !user.is_active || !passwordValid) {
    await audit({ action: 'auth.login_failed', metadata: { username: result.data.username }, ipAddress: request.ip });
    return html(reply.code(401), loginPage({ error: 'Неверный логин или пароль.' }));
  }

  await createSession(user.id, request, reply);
  await db.query('UPDATE admin_users SET last_login_at = now() WHERE id = $1', [user.id]);
  await audit({ actorId: user.id, action: 'auth.login', targetType: 'admin_user', targetId: user.id, ipAddress: request.ip });
  return reply.redirect('/admin/', 303);
});

app.post('/admin/logout', async (request, reply) => {
  const auth = await requireAuth(request, reply);
  if (!auth) return;
  if (!validCsrf(auth, request, reply)) return;
  await destroySession(request, reply);
  await audit({ actorId: auth.user.id, action: 'auth.logout', ipAddress: request.ip });
  return reply.redirect('/admin/login?notice=signed_out', 303);
});

app.get('/admin/', async (request, reply) => {
  const auth = await requireAuth(request, reply);
  if (!auth) return;
  const uploads = await listUploads();
  const query = queryParams(request);
  return html(reply, dashboardPage({ auth, uploads, notice: query.notice, error: query.error }));
});

app.post('/admin/uploads', async (request, reply) => {
  const auth = await requireAuth(request, reply);
  if (!auth) return;
  await mkdir(config.UPLOAD_DIR, { recursive: true });

  let csrf = '';
  let savedPath = '';
  let originalName = '';
  try {
    for await (const part of request.parts()) {
      if (part.type === 'field') {
        if (part.fieldname === 'csrf') csrf = String(part.value);
        continue;
      }
      if (part.fieldname !== 'price' || savedPath) {
        part.file.resume();
        continue;
      }

      originalName = part.filename;
      const extension = extname(originalName).toLowerCase();
      if (!['.xls', '.xlsx'].includes(extension)) throw new Error('Допустимы только файлы .xls и .xlsx.');
      savedPath = join(config.UPLOAD_DIR, `${randomUUID()}${extension}`);
      await pipeline(part.file, createWriteStream(savedPath, { flags: 'wx', mode: 0o600 }));
      if (part.file.truncated) throw new Error('Размер файла превышает допустимый лимит.');
    }

    if (!verifyCsrf(auth, csrf)) {
      if (savedPath) await rm(savedPath, { force: true });
      return reply.code(403).type('text/plain').send('Форма устарела. Обновите страницу.');
    }
    if (!savedPath) throw new Error('Excel-файл не выбран.');
    if (!await hasExcelSignature(savedPath)) throw new Error('Содержимое файла не соответствует формату Excel.');

    const fileInfo = await stat(savedPath);
    const catalog = parseExcelCatalog(savedPath, { updatedAt: new Date() });
    const upload = await db.query<{ id: string }>(
      `INSERT INTO catalog_uploads
        (original_name, storage_path, file_size, status, product_count, category_count, summary, created_by)
       VALUES ($1, $2, $3, 'validated', $4, $5, $6, $7) RETURNING id`,
      [originalName, savedPath, fileInfo.size, catalog.products.length, catalog.categories.length, JSON.stringify({ sheetName: catalog.sheetName, updatedAt: catalog.updatedAt }), auth.user.id],
    );
    await audit({ actorId: auth.user.id, action: 'catalog.upload_validated', targetType: 'catalog_upload', targetId: upload.rows[0].id, metadata: { originalName, products: catalog.products.length }, ipAddress: request.ip });
    return reply.redirect('/admin/?notice=uploaded', 303);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Не удалось обработать файл.';
    if (savedPath) {
      const fileInfo = await stat(savedPath).catch(() => null);
      await db.query(
        `INSERT INTO catalog_uploads
          (original_name, storage_path, file_size, status, error_message, created_by)
         VALUES ($1, $2, $3, 'rejected', $4, $5)`,
        [originalName || 'unknown', savedPath, fileInfo?.size ?? 0, message.slice(0, 2000), auth.user.id],
      );
    }
    await audit({ actorId: auth.user.id, action: 'catalog.upload_rejected', metadata: { originalName, error: message }, ipAddress: request.ip });
    return reply.redirect('/admin/?error=invalid_file', 303);
  }
});

app.post<{ Params: { id: string } }>('/admin/uploads/:id/publish', async (request, reply) => {
  const auth = await requireAuth(request, reply);
  if (!auth) return;
  if (!validCsrf(auth, request, reply)) return;
  try {
    await publishCatalog(request.params.id, auth.user.id, request.ip);
    return reply.redirect('/admin/?notice=published', 303);
  } catch (error) {
    if (error instanceof PublicationInProgressError) {
      request.log.warn({ uploadId: request.params.id }, 'Catalog publication already in progress');
      return reply.redirect('/admin/', 303);
    }
    request.log.error(error, 'Catalog publication failed');
    return reply.redirect('/admin/?error=publish_failed', 303);
  }
});

app.get<{ Params: { id: string } }>('/admin/uploads/:id/download', async (request, reply) => {
  const auth = await requireAuth(request, reply);
  if (!auth) return;
  const result = await db.query<{ storage_path: string; original_name: string }>(
    'SELECT storage_path, original_name FROM catalog_uploads WHERE id = $1',
    [request.params.id],
  );
  const upload = result.rows[0];
  if (!upload) return reply.code(404).type('text/plain').send('Файл не найден.');
  reply.header('Content-Type', 'application/octet-stream');
  reply.header('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(upload.original_name)}`);
  return reply.send(createReadStream(upload.storage_path));
});

app.get('/admin/users', async (request, reply) => {
  const auth = await requireOwner(request, reply);
  if (!auth) return;
  const users = await listUsers();
  const query = queryParams(request);
  return html(reply, usersPage({ auth, users, notice: query.notice, error: query.error }));
});

app.post('/admin/users', async (request, reply) => {
  const auth = await requireOwner(request, reply);
  if (!auth) return;
  if (!validCsrf(auth, request, reply)) return;
  const result = createUserSchema.safeParse(bodyRecord(request));
  if (!result.success || validatePassword(result.data.password)) return reply.redirect('/admin/users?error=invalid_form', 303);
  try {
    const passwordHash = await hashPassword(result.data.password);
    const created = await db.query<{ id: string }>(
      `INSERT INTO admin_users (username, password_hash, role) VALUES ($1, $2, $3) RETURNING id`,
      [result.data.username, passwordHash, result.data.role],
    );
    await audit({ actorId: auth.user.id, action: 'admin.created', targetType: 'admin_user', targetId: created.rows[0].id, metadata: { username: result.data.username, role: result.data.role }, ipAddress: request.ip });
    return reply.redirect('/admin/users?notice=user_created', 303);
  } catch (error) {
    if (isUniqueViolation(error)) return reply.redirect('/admin/users?error=duplicate_user', 303);
    throw error;
  }
});

app.post<{ Params: { id: string } }>('/admin/users/:id/toggle', async (request, reply) => {
  const auth = await requireOwner(request, reply);
  if (!auth) return;
  if (!validCsrf(auth, request, reply)) return;
  if (request.params.id === auth.user.id) return reply.redirect('/admin/users?error=invalid_form', 303);
  const result = await db.query<{ is_active: boolean }>(
    `UPDATE admin_users SET is_active = NOT is_active, updated_at = now() WHERE id = $1 RETURNING is_active`,
    [request.params.id],
  );
  if (!result.rows[0]) return reply.code(404).type('text/plain').send('Администратор не найден.');
  if (!result.rows[0].is_active) await db.query('DELETE FROM admin_sessions WHERE user_id = $1', [request.params.id]);
  await audit({ actorId: auth.user.id, action: result.rows[0].is_active ? 'admin.enabled' : 'admin.disabled', targetType: 'admin_user', targetId: request.params.id, ipAddress: request.ip });
  return reply.redirect('/admin/users?notice=user_updated', 303);
});

app.post<{ Params: { id: string } }>('/admin/users/:id/password', async (request, reply) => {
  const auth = await requireOwner(request, reply);
  if (!auth) return;
  if (!validCsrf(auth, request, reply)) return;
  if (request.params.id === auth.user.id) return reply.redirect('/admin/users?error=invalid_form', 303);
  const password = bodyRecord(request).password;
  if (typeof password !== 'string' || validatePassword(password)) return reply.redirect('/admin/users?error=invalid_form', 303);
  const passwordHash = await hashPassword(password);
  await db.query('UPDATE admin_users SET password_hash = $2, updated_at = now() WHERE id = $1', [request.params.id, passwordHash]);
  await db.query('DELETE FROM admin_sessions WHERE user_id = $1', [request.params.id]);
  await audit({ actorId: auth.user.id, action: 'admin.password_reset', targetType: 'admin_user', targetId: request.params.id, ipAddress: request.ip });
  return reply.redirect('/admin/users?notice=user_updated', 303);
});

app.get('/admin/profile', async (request, reply) => {
  const auth = await requireAuth(request, reply);
  if (!auth) return;
  const query = queryParams(request);
  return html(reply, profilePage({ auth, notice: query.notice, error: query.error }));
});

app.post('/admin/password', async (request, reply) => {
  const auth = await requireAuth(request, reply);
  if (!auth) return;
  if (!validCsrf(auth, request, reply)) return;
  const result = changePasswordSchema.safeParse(bodyRecord(request));
  if (!result.success || validatePassword(result.data.newPassword)) return reply.redirect('/admin/profile?error=invalid_password', 303);
  const user = await db.query<{ password_hash: string }>('SELECT password_hash FROM admin_users WHERE id = $1', [auth.user.id]);
  if (!user.rows[0] || !await verifyPassword(user.rows[0].password_hash, result.data.currentPassword)) {
    return reply.redirect('/admin/profile?error=invalid_password', 303);
  }
  const passwordHash = await hashPassword(result.data.newPassword);
  await db.query('UPDATE admin_users SET password_hash = $2, updated_at = now() WHERE id = $1', [auth.user.id, passwordHash]);
  await db.query('DELETE FROM admin_sessions WHERE user_id = $1 AND id <> $2', [auth.user.id, auth.sessionId]);
  await audit({ actorId: auth.user.id, action: 'auth.password_changed', targetType: 'admin_user', targetId: auth.user.id, ipAddress: request.ip });
  return reply.redirect('/admin/profile?notice=password_changed', 303);
});

app.setNotFoundHandler(async (request, reply) => {
  if (request.url.startsWith('/admin')) return reply.code(404).type('text/plain').send('Страница кабинета не найдена.');
  return reply.code(404).send({ error: 'Not found' });
});

app.setErrorHandler((error, request, reply) => {
  request.log.error(error);
  let statusCode = 500;
  if (typeof error === 'object' && error !== null && 'statusCode' in error) {
    const errorStatusCode = error.statusCode;
    if (typeof errorStatusCode === 'number' && errorStatusCode >= 400 && errorStatusCode < 500) {
      statusCode = errorStatusCode;
    }
  }

  if (request.url.startsWith('/admin')) {
    const message = statusCode === 429
      ? 'Слишком много попыток входа. Подождите 15 минут и повторите попытку.'
      : 'Внутренняя ошибка. Повторите попытку позже.';
    return html(reply.code(statusCode), loginPage({ error: message }));
  }

  return reply.code(statusCode).send({
    error: statusCode === 429 ? 'Too many requests' : 'Internal server error',
  });
});

await connectDatabase();
await migrateDatabase();
await refreshPublishedCatalogIfRequired();
const dummyPasswordHash = await hashPassword('not-a-real-password-for-timing');

const shutdown = async () => {
  await app.close();
  await closeDatabase();
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

await app.listen({ host: config.HOST, port: config.PORT });

async function requireAuth(request: FastifyRequest, reply: FastifyReply): Promise<AuthContext | null> {
  const auth = await readSession(request);
  if (!auth) {
    reply.redirect('/admin/login');
    return null;
  }
  return auth;
}

async function requireOwner(request: FastifyRequest, reply: FastifyReply): Promise<AuthContext | null> {
  const auth = await requireAuth(request, reply);
  if (!auth) return null;
  if (auth.user.role !== 'owner') {
    reply.code(403).type('text/plain').send('Недостаточно прав.');
    return null;
  }
  return auth;
}

function validCsrf(auth: AuthContext, request: FastifyRequest, reply: FastifyReply): boolean {
  const valid = verifyCsrf(auth, bodyRecord(request).csrf);
  if (!valid) reply.code(403).type('text/plain').send('Форма устарела. Обновите страницу.');
  return valid;
}

async function listUploads(): Promise<UploadRow[]> {
  const result = await db.query<UploadRow>(
    `SELECT cu.id, cu.original_name, cu.file_size, cu.status, cu.product_count,
            cu.category_count, cu.error_message, cu.created_at, cu.published_at,
            au.username AS created_by_name
       FROM catalog_uploads cu JOIN admin_users au ON au.id = cu.created_by
      ORDER BY cu.created_at DESC LIMIT 30`,
  );
  return result.rows;
}

async function listUsers(): Promise<UserRow[]> {
  const result = await db.query<UserRow>(
    `SELECT id, username, role, is_active, created_at, last_login_at
       FROM admin_users ORDER BY role DESC, username`,
  );
  return result.rows;
}

async function hasExcelSignature(path: string): Promise<boolean> {
  const handle = await open(path, 'r');
  try {
    const bytes = Buffer.alloc(8);
    await handle.read(bytes, 0, bytes.length, 0);
    const ole = bytes.equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]));
    const zip = bytes.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04]));
    return ole || zip;
  } finally {
    await handle.close();
  }
}

async function connectDatabase(): Promise<void> {
  for (let attempt = 1; attempt <= 20; attempt += 1) {
    try {
      await db.query('SELECT 1');
      return;
    } catch (error) {
      if (attempt === 20) throw error;
      await new Promise((resolvePromise) => setTimeout(resolvePromise, 1500));
    }
  }
}

function html(reply: FastifyReply, content: string): FastifyReply {
  return reply.type('text/html; charset=utf-8').send(content);
}

function bodyRecord(request: FastifyRequest): Record<string, unknown> {
  return request.body && typeof request.body === 'object' ? request.body as Record<string, unknown> : {};
}

function queryParams(request: FastifyRequest): Record<string, string | undefined> {
  return request.query && typeof request.query === 'object' ? request.query as Record<string, string | undefined> : {};
}

function isUniqueViolation(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === '23505';
}

const username = z.string().trim().min(3).max(80).regex(/^[\p{L}\p{N}._-]+$/u);
const loginSchema = z.object({ username, password: z.string().min(1).max(128) });
const createUserSchema = z.object({ username, password: z.string(), role: z.enum(['owner', 'admin']) });
const changePasswordSchema = z.object({ currentPassword: z.string().max(128), newPassword: z.string().max(128) });
