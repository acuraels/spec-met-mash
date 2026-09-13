import { readFileSync, statSync } from 'node:fs';
import { basename } from 'node:path';
import * as XLSX from 'xlsx';
import { z } from 'zod';
import { compactText, createSlug, normalizeSearch } from './normalize';
import type { Catalog, CatalogCategory, CatalogLot, CatalogProduct } from './types';

const cellSchema = z.union([z.string(), z.number(), z.date(), z.null(), z.undefined()]);
const rowSchema = z.array(cellSchema).max(32);

const categoryDefinitions = [
  { match: 'трубы котельные', name: 'Котельные трубы', slug: 'kotelnye-truby' },
  { match: 'трубы бесшовные', name: 'Бесшовные трубы', slug: 'besshovnye-truby' },
  { match: 'лист', name: 'Листовой прокат', slug: 'listovoy-prokat' },
  { match: 'балка', name: 'Сортовой металлопрокат', slug: 'sortovoy-metalloprokat' },
  { match: 'краны шаровые', name: 'Краны и клапаны', slug: 'krany-i-klapany' },
  { match: 'гидроцилинд', name: 'Промышленное оборудование', slug: 'oborudovanie' },
  { match: 'сварочные материалы', name: 'Сварочные материалы', slug: 'svarochnye-materialy' },
] as const;

type CategoryDefinition = (typeof categoryDefinitions)[number];

type ParsedRow = {
  name: string;
  category: CategoryDefinition;
  lot: CatalogLot;
};

type ParseExcelCatalogOptions = {
  updatedAt?: Date;
};

export function parseExcelCatalog(filePath: string, options: ParseExcelCatalogOptions = {}): Catalog {
  const workbook = XLSX.read(readFileSync(filePath), { cellDates: true });
  const sheetName = workbook.SheetNames[0];

  if (!sheetName) {
    throw new Error(`Catalog error: workbook ${basename(filePath)} has no sheets.`);
  }

  const sheet = workbook.Sheets[sheetName];
  const rawRows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: null,
    raw: false,
  });

  const rows: ParsedRow[] = [];
  let currentCategory: CategoryDefinition | null = null;
  let currentPriceUnit: CatalogLot['priceUnit'] = 'other';

  rawRows.forEach((rawRow, index) => {
    const parsed = rowSchema.safeParse(rawRow);

    if (!parsed.success) {
      throw new Error(
        `Catalog error: sheet "${sheetName}", row ${index + 1} has unsupported cell data.`,
      );
    }

    const values = parsed.data.map(cellText);
    const firstCell = compactText(values[0] ?? '');
    const quantityHeader = normalizeSearch(values[1] ?? '');
    const priceHeader = normalizeSearch(values[3] ?? '');

    if (/колич/.test(quantityHeader) && /цена/.test(priceHeader)) {
      currentCategory = findCategory(firstCell);
      currentPriceUnit = inferHeaderPriceUnit(quantityHeader, priceHeader);

      if (!currentCategory) {
        throw new Error(
          `Catalog error: sheet "${sheetName}", row ${index + 1}: unknown category "${firstCell}".`,
        );
      }

      return;
    }

    if (!currentCategory || !firstCell) {
      return;
    }

    const quantity = compactText(values[1] ?? '');
    const length = compactText(values[2] ?? '');
    const priceText = compactText(values[3] ?? '');
    const location = compactText(values[4] ?? '');
    const note = compactText(values[5] ?? '');

    if (!quantity && !length && !priceText && !location && !note) {
      return;
    }

    rows.push({
      name: firstCell,
      category: currentCategory,
      lot: {
        row: index + 1,
        quantity,
        quantityValue: parseQuantity(quantity),
        length,
        price: parsePrice(priceText),
        priceText,
        priceUnit: inferPriceUnit(quantity, priceText, currentPriceUnit),
        location,
        note,
      },
    });
  });

  if (rows.length === 0) {
    throw new Error(`Catalog error: sheet "${sheetName}" does not contain product rows.`);
  }

  const products = groupProducts(rows);
  const categories = buildCategories(products);
  const updatedAt = resolveUpdatedAt(workbook, filePath, options.updatedAt);

  return {
    products,
    categories,
    sourceFile: basename(filePath),
    updatedAt: updatedAt.toISOString(),
    updatedLabel: formatUpdatedDate(updatedAt),
    sheetName,
  };
}

function cellText(value: z.infer<typeof cellSchema>): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return value.toISOString();
  return String(value);
}

function findCategory(value: string): CategoryDefinition | null {
  const normalized = normalizeSearch(value);
  return categoryDefinitions.find(({ match }) => normalized.includes(match)) ?? null;
}

function parsePrice(value: string): number | null {
  const match = value.match(/[\d][\d\s,.]*/);
  if (!match) return null;

  const numeric = match[0].replace(/\s/g, '').replace(/,/g, '');
  const price = Number(numeric);
  return Number.isFinite(price) ? Math.round(price) : null;
}

function parseQuantity(value: string): number | null {
  const match = value.match(/[\d][\d\s,.]*/);
  if (!match) return null;

  let numeric = match[0].replace(/\s/g, '');
  if (numeric.includes('.') && numeric.includes(',')) {
    numeric = numeric.replace(/,/g, '');
  } else if (numeric.includes(',')) {
    numeric = numeric.replace(',', '.');
  }

  const quantity = Number(numeric);
  return Number.isFinite(quantity) ? quantity : null;
}

function inferHeaderPriceUnit(quantityHeader: string, priceHeader: string): CatalogLot['priceUnit'] {
  return detectPriceUnit(quantityHeader) ?? detectPriceUnit(priceHeader) ?? 'other';
}

function inferPriceUnit(
  quantity: string,
  priceText: string,
  fallback: CatalogLot['priceUnit'],
): CatalogLot['priceUnit'] {
  return detectPriceUnit(priceText) ?? detectPriceUnit(quantity) ?? fallback;
}

function detectPriceUnit(value: string): CatalogLot['priceUnit'] | null {
  const normalized = normalizeSearch(value);
  if (/шт|штук/.test(normalized)) return 'piece';
  if (/тонн|(?:^|\s)т(?:\s|$)/.test(normalized)) return 'ton';
  if (/руб\s*\/?\s*м|за\s+метр/.test(normalized)) return 'meter';
  return null;
}

function groupProducts(rows: ParsedRow[]): CatalogProduct[] {
  const groups = new Map<string, ParsedRow[]>();

  rows.forEach((row) => {
    const key = `${row.category.slug}:${normalizeSearch(row.name)}`;
    const group = groups.get(key) ?? [];
    group.push(row);
    groups.set(key, group);
  });

  const usedSlugs = new Set<string>();

  return [...groups.entries()].map(([key, group]) => {
    const first = group[0];
    let slug = createSlug(first.name) || `product-${first.lot.row}`;

    if (usedSlugs.has(slug)) {
      slug = `${slug}-${stableHash(key)}`;
    }
    usedSlugs.add(slug);

    const lots = group.map(({ lot }) => lot);
    const prices = lots.flatMap(({ price }) => (price === null ? [] : [price]));
    const quantities = lots.flatMap(({ quantityValue }) => (
      quantityValue === null ? [] : [quantityValue]
    ));
    const priceUnits = new Set(lots.map(({ priceUnit }) => priceUnit));
    const size = extractSize(first.name);
    const steelGrade = extractSteelGrade(first.name);
    const standards = extractStandards(first.name);

    return {
      id: `${first.category.slug}-${first.lot.row}`,
      slug,
      name: first.name,
      category: first.category.name,
      categorySlug: first.category.slug,
      size,
      steelGrade,
      standards,
      searchText: normalizeSearch([
        first.name,
        first.category.name,
        size,
        steelGrade,
        ...standards,
        ...lots.flatMap(({ quantity, length, location, note }) => [quantity, length, location, note]),
      ].join(' ')),
      priceMin: prices.length ? Math.min(...prices) : null,
      priceMax: prices.length ? Math.max(...prices) : null,
      priceUnit: priceUnits.size === 1 ? lots[0].priceUnit : 'other',
      quantityTotal: quantities.length
        ? quantities.reduce((total, quantity) => total + quantity, 0)
        : null,
      lots,
    } satisfies CatalogProduct;
  });
}

function extractSize(value: string): string {
  const internationalProfile = value.match(/\b(?:HEA|HEB|HEM|IPE|IPN)\s*-?\s*\d+(?:[.,]\d+)?\b/i);
  if (internationalProfile) return compactText(internationalProfile[0]).toUpperCase();

  const nominalDiameter = value.match(
    /(?:^|[\s(/])((?:ДУ|ДН|DN)\s*-?\s*\d+(?:[.,]\d+)?)(?=$|[\s,;)])/i,
  );
  if (nominalDiameter) {
    return compactText(nominalDiameter[1])
      .replace(/^(?:ДУ|ДН|DN)\s*-?\s*/i, 'Ду')
      .replace(',', '.');
  }

  const millimeters = value.match(
    /(?:^|\s)(?:ЛИСТ|КРУГ|КВАДРАТ|ШЕСТИГРАННИК)\s+(\d+(?:[.,]\d+)?)\s*ММ(?=$|[\s/]|AISI)/i,
  );
  if (millimeters) return `${millimeters[1].replace(',', '.')} мм`;

  const dimensions = value.match(
    /(\d+(?:[.,]\d+)?(?:\s*[xх×*]\s*\d+(?:[.,]\d+)?){1,2})(?![\dА-ЯA-Z])/i,
  );
  if (dimensions) {
    return dimensions[1]
      .replace(/\s*[xх×*]\s*/gi, '×')
      .replace(/,/g, '.');
  }

  const beamProfile = value.match(/(?:^|\s)БАЛКА\s+(\d+(?:ДК|К|Ш|Б|М)\d*)(?=$|\s)/i);
  if (beamProfile) return beamProfile[1].toUpperCase();

  const channel = value.match(/(?:^|\s)ШВЕЛЛЕР\s+(\d+\s*[ПУ])(?=$|\s)/i);
  if (channel) return compactText(channel[1]).toUpperCase();

  return '';
}

function extractSteelGrade(value: string): string {
  const explicit = value.match(
    /(?:^|\s)ст(?:аль)?\.?\s*(\d[0-9А-ЯA-Z-]*)(?=$|[\s,;/)])/i,
  );
  if (explicit) return explicit[1].toUpperCase();

  const aisi = value.match(/\bAISI\s*\d+[A-Z]?\b/i);
  if (aisi) return compactText(aisi[0]).toUpperCase();

  const european = value.match(/\b(?:S|P)\d{3}[A-Z0-9-]*\b/i);
  if (european) return european[0].toUpperCase();

  const alloyCandidates = [...value.matchAll(
    /(?:^|[^0-9А-ЯA-Z])(\d{1,2}(?:Х|Г|С|М|Н|Т|Ф|К|В|Ю|Ч|Д|Р|Л|Б|А|Ц|П|Э|И)[0-9А-Я-]*)(?=$|[^0-9А-ЯA-Z])/gi,
  )].map((match) => match[1]);
  const alloy = alloyCandidates.find(
    (candidate) => !/^\d+Х\d+(?:[.,]\d+)?$/i.test(candidate),
  );
  return alloy?.toUpperCase() ?? '';
}

function extractStandards(value: string): string[] {
  const matches = value.match(
    /(?:ГОСТ(?:\s+Р)?|ТУ|ОСТ|СТП|[ЕE][НN]|[АA][СS][ТT][МM])\s*-?\s*[А-ЯA-Z]?-?\d[\dА-ЯA-Z./-]*/gi,
  ) ?? [];

  return [...new Set(matches.map(normalizeStandard))];
}

function normalizeStandard(value: string): string {
  return compactText(value)
    .toUpperCase()
    .replace(/^[ЕE][НN](?=\s)/, 'EN')
    .replace(/^[АA][СS][ТT][МM](?=\s)/, 'ASTM')
    .replace(/^ASTM\s+А-/, 'ASTM A-')
    .replace(/\/(?=[SP]\d)[^\s]*$/i, '')
    .replace(
      /\/(?=\d{1,2}(?:Х|Г|С|М|Н|Т|Ф|К|В|Ю|Ч|Д|Р|Л|Б|А|Ц|П|Э|И))[^\s]*$/i,
      '',
    );
}

function buildCategories(products: CatalogProduct[]): CatalogCategory[] {
  return categoryDefinitions
    .map(({ name, slug }) => ({
      name,
      slug,
      count: products.filter((product) => product.categorySlug === slug).length,
    }))
    .filter(({ count }) => count > 0);
}

function stableHash(value: string): string {
  let hash = 2166136261;
  for (const character of value) {
    hash ^= character.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36).slice(0, 6);
}

function resolveUpdatedAt(workbook: XLSX.WorkBook, filePath: string, override?: Date): Date {
  const workbookDate = workbook.Props?.ModifiedDate;
  const candidate = override ?? (workbookDate ? new Date(workbookDate) : statSync(filePath).mtime);
  return Number.isNaN(candidate.getTime()) ? statSync(filePath).mtime : candidate;
}

function formatUpdatedDate(date: Date): string {
  return new Intl.DateTimeFormat('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'Asia/Yekaterinburg',
  }).format(date);
}
