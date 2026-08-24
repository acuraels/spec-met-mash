import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, extname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const distDirectory = resolve(repositoryRoot, 'frontend', 'dist');
const basePath = normalizeBase(process.env.BASE_PATH ?? '/spec-met-mash/');
const failures = [];

if (!existsSync(distDirectory)) {
  throw new Error(`Preview artifact does not exist: ${distDirectory}`);
}

for (const file of walk(distDirectory)) {
  const extension = extname(file);

  if (extension === '.html') {
    const html = readFileSync(file, 'utf8');

    for (const match of html.matchAll(/(?:href|src)=["']([^"']+)["']/g)) {
      verifyReference(match[1], file);
    }

    for (const match of html.matchAll(/srcset=["']([^"']+)["']/g)) {
      for (const candidate of match[1].split(',')) {
        verifyReference(candidate.trim().split(/\s+/)[0], file);
      }
    }
  }

  if (extension === '.css') {
    const css = readFileSync(file, 'utf8');

    for (const match of css.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g)) {
      verifyReference(match[1], file);
    }
  }
}

if (failures.length > 0) {
  console.error('GitHub Pages artifact validation failed:');
  failures.forEach((failure) => console.error(`- ${failure}`));
  process.exit(1);
}

console.log(`GitHub Pages artifact is valid for base path ${basePath}`);

function normalizeBase(value) {
  const withLeadingSlash = value.startsWith('/') ? value : `/${value}`;
  return withLeadingSlash.endsWith('/') ? withLeadingSlash : `${withLeadingSlash}/`;
}

function* walk(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);

    if (entry.isDirectory()) {
      yield* walk(path);
    } else if (entry.isFile()) {
      yield path;
    }
  }
}

function verifyReference(reference, sourceFile) {
  if (!reference || /^(?:[a-z][a-z\d+.-]*:|#|\/\/)/i.test(reference)) {
    return;
  }

  const pathname = reference.split(/[?#]/, 1)[0];
  let target;

  if (pathname.startsWith('/')) {
    if (!pathname.startsWith(basePath)) {
      failures.push(`${display(sourceFile)} uses a root path without ${basePath}: ${reference}`);
      return;
    }

    target = resolve(distDirectory, pathname.slice(basePath.length));
  } else {
    target = resolve(dirname(sourceFile), pathname);
  }

  if (!target.startsWith(`${distDirectory}${sep}`) && target !== distDirectory) {
    failures.push(`${display(sourceFile)} points outside the artifact: ${reference}`);
    return;
  }

  const expectedTarget = pathname.endsWith('/') ? join(target, 'index.html') : target;

  if (!existsSync(expectedTarget)) {
    failures.push(`${display(sourceFile)} references a missing file: ${reference}`);
  }
}

function display(file) {
  return relative(repositoryRoot, file).replaceAll(sep, '/');
}
