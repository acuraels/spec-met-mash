import { spawn } from 'node:child_process';
import { chmod, cp, copyFile, mkdir, readFile, readdir, rename, rm, symlink, writeFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { parseExcelCatalog } from '@spec-met-mash/catalog';
import { config } from './config.js';
import { audit, db } from './db.js';

const publishLockId = 2_026_091_801;

export class PublicationInProgressError extends Error {
  constructor() {
    super('Другая публикация уже выполняется. Повторите попытку через минуту.');
    this.name = 'PublicationInProgressError';
  }
}

type UploadRecord = {
  id: string;
  storage_path: string;
  original_name: string;
  status: string;
  created_by: string;
};

export async function publishCatalog(
  uploadId: string,
  actorId: string,
  ipAddress?: string,
  allowPublished = false,
): Promise<void> {
  const client = await db.connect();
  let locked = false;
  let startedPublishing = false;
  try {
    const lock = await client.query<{ locked: boolean }>('SELECT pg_try_advisory_lock($1) AS locked', [publishLockId]);
    locked = lock.rows[0]?.locked ?? false;
    if (!locked) throw new PublicationInProgressError();

    const result = await client.query<UploadRecord>(
      `SELECT id, storage_path, original_name, status, created_by
         FROM catalog_uploads WHERE id = $1 FOR UPDATE`,
      [uploadId],
    );
    const upload = result.rows[0];
    if (!upload) throw new Error('Загрузка не найдена.');
    if (!['validated', 'failed', ...(allowPublished ? ['published'] : [])].includes(upload.status)) {
      throw new Error('Этот файл нельзя опубликовать в текущем статусе.');
    }

    await client.query(
      `UPDATE catalog_uploads SET status = 'publishing', error_message = NULL WHERE id = $1`,
      [uploadId],
    );
    startedPublishing = true;

    const catalog = parseExcelCatalog(upload.storage_path, { updatedAt: new Date() });
    const releaseName = `catalog-${upload.id}-${Date.now()}`;
    const releasesDirectory = join(config.SITE_ROOT, 'releases');
    const releaseDirectory = join(releasesDirectory, releaseName);
    const stagingDirectory = join(config.APP_ROOT, 'frontend', '.publish', releaseName);
    const cacheDirectory = join(config.APP_ROOT, 'frontend', '.publish-cache', releaseName);
    await mkdir(releasesDirectory, { recursive: true });
    await mkdir(stagingDirectory, { recursive: true });
    await mkdir(cacheDirectory, { recursive: true });

    const extension = extname(upload.original_name).toLowerCase() === '.xlsx' ? '.xlsx' : '.xls';
    const publicPriceFile = `price-current${extension}`;
    const buildEnvironment = {
      ...process.env,
      SITE_URL: config.SITE_URL,
      BASE_PATH: '/',
      SITE_INDEXABLE: 'true',
      CATALOG_FILE: upload.storage_path,
      PRICE_FILE: publicPriceFile,
      FRONTEND_OUT_DIR: stagingDirectory,
      FRONTEND_DIST_DIR: stagingDirectory,
      FRONTEND_CACHE_DIR: cacheDirectory,
    };

    try {
      await run('npm', ['run', 'build'], buildEnvironment);
      const publicPricePath = join(stagingDirectory, publicPriceFile);
      await copyFile(upload.storage_path, publicPricePath);
      await chmod(publicPricePath, 0o644);
      await run('node', ['scripts/verify-seo-build.mjs'], buildEnvironment);
      await cp(stagingDirectory, releaseDirectory, { recursive: true, force: false, errorOnExist: true });
      await activateRelease(releaseDirectory, upload.id);
    } catch (error) {
      await rm(releaseDirectory, { recursive: true, force: true });
      throw error;
    } finally {
      await rm(stagingDirectory, { recursive: true, force: true });
      await rm(cacheDirectory, { recursive: true, force: true });
    }

    await client.query(
      `UPDATE catalog_uploads
          SET status = 'published', published_at = now(), release_path = $2,
              product_count = $3, category_count = $4, summary = $5, error_message = NULL
        WHERE id = $1`,
      [
        upload.id,
        releaseDirectory,
        catalog.products.length,
        catalog.categories.length,
        JSON.stringify({ sourceFile: upload.original_name, updatedAt: catalog.updatedAt }),
      ],
    );
    await audit({ actorId, action: 'catalog.published', targetType: 'catalog_upload', targetId: upload.id, ipAddress });
    await removeOldReleases(releasesDirectory, releaseDirectory);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Неизвестная ошибка публикации.';
    if (startedPublishing) {
      await db.query(
        `UPDATE catalog_uploads SET status = 'failed', error_message = $2
          WHERE id = $1 AND status = 'publishing'`,
        [uploadId, message.slice(0, 2000)],
      );
    }
    throw error;
  } finally {
    if (locked) await client.query('SELECT pg_advisory_unlock($1)', [publishLockId]);
    client.release();
  }
}

export async function refreshPublishedCatalogIfRequired(): Promise<void> {
  const buildId = await currentBuildId();
  const marker = await readFile(join(config.SITE_ROOT, '.catalog-managed'), 'utf8')
    .then((value) => JSON.parse(value) as { buildId?: string })
    .catch(() => null);
  if (marker?.buildId === buildId) return;

  const result = await db.query<{ id: string; created_by: string; storage_path: string }>(
    `SELECT id, created_by, storage_path FROM catalog_uploads
      WHERE status = 'published' ORDER BY published_at DESC LIMIT 1`,
  );
  const upload = result.rows[0];
  if (!upload) return;

  try {
    parseExcelCatalog(upload.storage_path);
    await publishCatalog(upload.id, upload.created_by, undefined, true);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(
      `Не удалось пересобрать ранее опубликованный каталог; действующий release сохранён: ${message}\n`,
    );
  }
}

async function activateRelease(releaseDirectory: string, uploadId: string): Promise<void> {
  await mkdir(config.SITE_ROOT, { recursive: true });
  const temporaryLink = join(config.SITE_ROOT, `.current-${process.pid}-${Date.now()}`);
  const currentLink = join(config.SITE_ROOT, 'current');
  await symlink(releaseDirectory, temporaryLink, 'dir');
  await rename(temporaryLink, currentLink);
  await writeFile(
    join(config.SITE_ROOT, '.catalog-managed'),
    JSON.stringify({
      uploadId,
      releaseDirectory,
      buildId: await currentBuildId(),
      publishedAt: new Date().toISOString(),
    }),
    'utf8',
  );
}

async function currentBuildId(): Promise<string> {
  return readFile(join(config.APP_ROOT, '.build-id'), 'utf8')
    .then((value) => value.trim())
    .catch(() => 'development');
}

async function removeOldReleases(releasesDirectory: string, activeRelease: string): Promise<void> {
  const entries = await readdir(releasesDirectory, { withFileTypes: true });
  const catalogReleases = entries
    .filter((entry) => entry.isDirectory() && entry.name.startsWith('catalog-'))
    .map((entry) => ({
      path: join(releasesDirectory, entry.name),
      timestamp: releaseTimestamp(entry.name),
    }))
    .sort((left, right) => right.timestamp - left.timestamp || right.path.localeCompare(left.path));

  const retained = new Set<string>();
  if (catalogReleases.some((release) => release.path === activeRelease)) {
    retained.add(activeRelease);
  }
  for (const release of catalogReleases) {
    if (retained.size >= 5) break;
    retained.add(release.path);
  }

  for (const release of catalogReleases) {
    if (!retained.has(release.path)) {
      await rm(release.path, { recursive: true, force: true });
    }
  }
}

function releaseTimestamp(name: string): number {
  const timestamp = name.match(/-(\d{13})$/)?.[1];
  return timestamp ? Number(timestamp) : 0;
}

async function run(command: string, args: string[], environment: NodeJS.ProcessEnv): Promise<void> {
  await new Promise<void>((resolvePromise, reject) => {
    const child = spawn(command, args, {
      cwd: config.APP_ROOT,
      env: environment,
      shell: process.platform === 'win32',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let output = '';
    child.stdout.on('data', (chunk) => { output = appendOutput(output, chunk); });
    child.stderr.on('data', (chunk) => { output = appendOutput(output, chunk); });
    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0) resolvePromise();
      else reject(new Error(`Сборка завершилась с кодом ${code}. ${output.slice(-3000)}`));
    });
  });
}

function appendOutput(current: string, chunk: unknown): string {
  const next = current + String(chunk);
  return next.length > 20_000 ? next.slice(-20_000) : next;
}
