import { readFileSync, statSync } from 'node:fs';
import { basename } from 'node:path';
import * as XLSX from 'xlsx';
import { z } from 'zod';
import { compactText, createSlug, normalizeSearch } from './normalize';
import type {
  Catalog,
  CatalogCategory,
  CatalogLot,
  CatalogProduct,
  PriceUnit,
  StockStatus,
} from './types';

const catalogSheetName = 'Каталог';
const expectedHeaders = [
  'Категория',
  'Наименование',
  'Количество',
  'Ед. количества',
  'Цена',
  'Ед. цены',
  'Склад',
  'Размер / характеристика',
  'Марка стали',
  'ГОСТ / ТУ',
  'Статус',
  'Примечание',
] as const;

const categoryDefinitions = [
  { name: 'Котельные трубы', slug: 'kotelnye-truby' },
  { name: 'Бесшовные трубы', slug: 'besshovnye-truby' },
  { name: 'Электросварные трубы', slug: 'elektrosvarnye-truby' },
  { name: 'Профильные трубы', slug: 'profilnye-truby' },
  { name: 'Листовой прокат', slug: 'listovoy-prokat' },
  { name: 'Лента и полоса', slug: 'lenta-i-polosa' },
  { name: 'Сортовой металлопрокат', slug: 'sortovoy-metalloprokat' },
  { name: 'Детали трубопроводов', slug: 'detali-truboprovodov' },
  { name: 'Сварочные материалы', slug: 'svarochnye-materialy' },
  { name: 'Крепёж', slug: 'krepezh' },
  { name: 'Трубопроводная арматура', slug: 'truboprovodnaya-armatura' },
  { name: 'Оборудование', slug: 'oborudovanie' },
  { name: 'Прочее', slug: 'prochee' },
] as const;

const categoryByName = new Map(
  categoryDefinitions.map((definition) => [normalizeSearch(definition.name), definition]),
);

const unitByName = new Map<string, PriceUnit>([
  ['т', 'ton'],
  ['тонна', 'ton'],
  ['тонны', 'ton'],
  ['шт', 'piece'],
  ['штука', 'piece'],
  ['штуки', 'piece'],
  ['м', 'meter'],
  ['метр', 'meter'],
  ['метры', 'meter'],
  ['кг', 'kilogram'],
  ['килограмм', 'kilogram'],
  ['килограммы', 'kilogram'],
]);

const statusByName = new Map<string, StockStatus | null>([
  ['в наличии', 'in_stock'],
  ['под заказ', 'on_order'],
  ['резерв', null],
  ['снят с продажи', null],
]);

const cellSchema = z.union([z.string(), z.number(), z.date(), z.null(), z.undefined()]);
const rowSchema = z.array(cellSchema).max(32);

type CategoryDefinition = (typeof categoryDefinitions)[number];

type ParsedRow = {
  name: string;
  category: CategoryDefinition;
  size: string;
  steelGrade: string;
  standards: string[];
  lot: CatalogLot;
};

type ParseExcelCatalogOptions = {
  updatedAt?: Date;
};

export function parseExcelCatalog(filePath: string, options: ParseExcelCatalogOptions = {}): Catalog {
  const workbook = XLSX.read(readFileSync(filePath), { cellDates: true });
  const sheet = workbook.Sheets[catalogSheetName];

  if (!sheet) {
    throw new Error(`Ошибка каталога: в файле ${basename(filePath)} нет листа «${catalogSheetName}».`);
  }

  assertNoFormulas(sheet);

  const rawRows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: null,
    raw: true,
  });

  const headerRow = parseRowCells(rawRows[0], 1);
  validateHeaders(headerRow);

  const rows: ParsedRow[] = [];

  rawRows.slice(1).forEach((rawRow, rowIndex) => {
    const excelRow = rowIndex + 2;
    const values = parseRowCells(rawRow, excelRow);
    if (values.every((value) => !cellText(value))) return;

    if (values.slice(expectedHeaders.length).some((value) => cellText(value))) {
      throw new Error(`Ошибка каталога: строка ${excelRow} содержит данные за пределами 12 утверждённых колонок.`);
    }

    const categoryText = requiredText(values[0], excelRow, expectedHeaders[0]);
    const category = categoryByName.get(normalizeSearch(categoryText));
    if (!category) {
      throw new Error(`Ошибка каталога: строка ${excelRow}, неизвестная категория «${categoryText}».`);
    }

    const name = requiredText(values[1], excelRow, expectedHeaders[1]);
    const quantityValue = requiredNumber(values[2], excelRow, expectedHeaders[2], true);
    const quantityUnit = requiredUnit(values[3], excelRow, expectedHeaders[3]);
    const price = optionalPrice(values[4], excelRow);
    const priceUnit = requiredUnit(values[5], excelRow, expectedHeaders[5]);
    const location = requiredText(values[6], excelRow, expectedHeaders[6]);
    const size = optionalText(values[7]);
    const steelGrade = optionalText(values[8]);
    const standards = splitStandards(optionalText(values[9]));
    const statusText = requiredText(values[10], excelRow, expectedHeaders[10]);
    const normalizedStatus = normalizeSearch(statusText);

    if (!statusByName.has(normalizedStatus)) {
      throw new Error(`Ошибка каталога: строка ${excelRow}, неизвестный статус «${statusText}».`);
    }

    const status = statusByName.get(normalizedStatus);
    if (status === null || status === undefined) return;
    if (status === 'in_stock' && quantityValue <= 0) {
      throw new Error(`Ошибка каталога: строка ${excelRow}, для статуса «В наличии» количество должно быть больше нуля.`);
    }

    rows.push({
      name,
      category,
      size,
      steelGrade,
      standards,
      lot: {
        row: excelRow,
        quantity: formatRawNumber(quantityValue),
        quantityValue,
        quantityUnit,
        length: size,
        price,
        priceText: '',
        priceUnit,
        location,
        status,
        note: optionalText(values[11]),
      },
    });
  });

  if (rows.length === 0) {
    throw new Error(`Ошибка каталога: лист «${catalogSheetName}» не содержит публикуемых товарных позиций.`);
  }

  const products = buildProducts(rows);
  const categories = buildCategories(products);
  const updatedAt = resolveUpdatedAt(workbook, filePath, options.updatedAt);

  return {
    products,
    categories,
    sourceFile: basename(filePath),
    updatedAt: updatedAt.toISOString(),
    updatedLabel: formatUpdatedDate(updatedAt),
    sheetName: catalogSheetName,
  };
}

function parseRowCells(rawRow: unknown, row: number): z.infer<typeof rowSchema> {
  const parsed = rowSchema.safeParse(rawRow ?? []);
  if (!parsed.success) {
    throw new Error(`Ошибка каталога: строка ${row} содержит неподдерживаемые данные.`);
  }
  return parsed.data;
}

function validateHeaders(values: z.infer<typeof rowSchema>): void {
  const actual = values.slice(0, expectedHeaders.length).map(cellText);
  const hasExtraHeaders = values.slice(expectedHeaders.length).some((value) => cellText(value));
  const mismatch = expectedHeaders.findIndex((header, index) => actual[index] !== header);

  if (mismatch >= 0 || hasExtraHeaders || actual.length !== expectedHeaders.length) {
    const expected = expectedHeaders.join(' | ');
    throw new Error(`Ошибка каталога: заголовки листа «${catalogSheetName}» не соответствуют шаблону. Ожидается: ${expected}.`);
  }
}

function assertNoFormulas(sheet: XLSX.WorkSheet): void {
  for (const [address, cell] of Object.entries(sheet)) {
    if (!address.startsWith('!') && cell?.f) {
      throw new Error(`Ошибка каталога: формулы не поддерживаются (ячейка ${address}). Вставьте готовое значение.`);
    }
  }
}

function cellText(value: z.infer<typeof cellSchema>): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return value.toISOString();
  return compactText(String(value));
}

function requiredText(value: z.infer<typeof cellSchema>, row: number, column: string): string {
  const result = cellText(value);
  if (!result) throw new Error(`Ошибка каталога: строка ${row}, не заполнена колонка «${column}».`);
  return result;
}

function optionalText(value: z.infer<typeof cellSchema>): string {
  return cellText(value);
}

function requiredNumber(
  value: z.infer<typeof cellSchema>,
  row: number,
  column: string,
  allowZero: boolean,
): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || (!allowZero && value === 0)) {
    throw new Error(`Ошибка каталога: строка ${row}, в колонке «${column}» должно быть число${allowZero ? ' не меньше нуля' : ' больше нуля'}.`);
  }
  return value;
}

function optionalPrice(value: z.infer<typeof cellSchema>, row: number): number | null {
  if (value === null || value === undefined || cellText(value) === '') return null;
  return requiredNumber(value, row, expectedHeaders[4], false);
}

function requiredUnit(value: z.infer<typeof cellSchema>, row: number, column: string): PriceUnit {
  const text = requiredText(value, row, column);
  const unit = unitByName.get(normalizeSearch(text));
  if (!unit) throw new Error(`Ошибка каталога: строка ${row}, неизвестная единица «${text}» в колонке «${column}».`);
  return unit;
}

function splitStandards(value: string): string[] {
  return [...new Set(value.split(/[;\n]+/).map(compactText).filter(Boolean))];
}

function formatRawNumber(value: number): string {
  return new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 6 }).format(value);
}

function buildProducts(rows: ParsedRow[]): CatalogProduct[] {
  const usedSlugs = new Set<string>();

  return rows.map((row) => {
    const baseSlug = createSlug(row.name) || `product-${row.lot.row}`;
    const slug = uniqueSlug(baseSlug, usedSlugs);

    return {
      id: `${row.category.slug}-${row.lot.row}`,
      slug,
      name: row.name,
      category: row.category.name,
      categorySlug: row.category.slug,
      size: row.size,
      steelGrade: row.steelGrade,
      standards: row.standards,
      searchText: normalizeSearch([
        row.name,
        row.category.name,
        row.size,
        row.steelGrade,
        ...row.standards,
        row.lot.quantity,
        row.lot.location,
        row.lot.note,
      ].join(' ')),
      priceMin: row.lot.price,
      priceMax: row.lot.price,
      priceUnit: row.lot.priceUnit,
      quantityTotal: row.lot.quantityValue,
      quantityUnit: row.lot.quantityUnit,
      status: row.lot.status,
      lots: [row.lot],
    } satisfies CatalogProduct;
  });
}

function uniqueSlug(baseSlug: string, usedSlugs: Set<string>): string {
  if (!usedSlugs.has(baseSlug)) {
    usedSlugs.add(baseSlug);
    return baseSlug;
  }

  let candidate = `${baseSlug}-2`;
  let occurrence = 2;
  while (usedSlugs.has(candidate)) {
    occurrence += 1;
    candidate = `${baseSlug}-${occurrence}`;
  }
  usedSlugs.add(candidate);
  return candidate;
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
