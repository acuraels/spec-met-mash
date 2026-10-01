import type { CatalogLot } from '@spec-met-mash/catalog';

type PriceUnit = CatalogLot['priceUnit'];

const priceUnitSuffix: Record<PriceUnit, string> = {
  ton: '/т',
  piece: '/шт',
  meter: '/м',
  kilogram: '/кг',
  other: '',
};

const priceFormatter = new Intl.NumberFormat('ru-RU');
const quantityFormatter = new Intl.NumberFormat('ru-RU', {
  maximumFractionDigits: 3,
});

const quantityUnitSuffix: Record<PriceUnit, string> = {
  ton: 'т',
  piece: 'шт',
  meter: 'м',
  kilogram: 'кг',
  other: '',
};

export function formatPrice(value: number | null, unit: PriceUnit = 'other'): string {
  if (value === null) return 'По запросу';
  return `${priceFormatter.format(value)} ₽${priceUnitSuffix[unit]}`;
}

export function formatPriceRange(
  min: number | null,
  max: number | null,
  unit: PriceUnit = 'other',
): string {
  if (min === null || max === null) return 'Цена по запросу';
  if (min === max) return formatPrice(min, unit);
  return `${priceFormatter.format(min)}–${priceFormatter.format(max)} ₽${priceUnitSuffix[unit]}`;
}

export function formatQuantity(value: number | null, unit: PriceUnit): string {
  if (value === null) return 'уточняется';
  const suffix = quantityUnitSuffix[unit];
  return `${quantityFormatter.format(value)}${suffix ? ` ${suffix}` : ''}`;
}

export function formatLocations(lots: Pick<CatalogLot, 'location'>[]): string {
  const locations = lots
    .map(({ location }) => normalizeLocation(location))
    .filter(Boolean);

  return [...new Set(locations)].join(' / ');
}

function normalizeLocation(value: string): string {
  const normalized = value.trim().replace(/^склад\s+/i, '').replace(/\s+/g, ' ');
  if (/екатеринбург/i.test(normalized)) return 'Екатеринбург';
  if (/подольск/i.test(normalized)) return 'Подольск';
  if (/шарыпово/i.test(normalized)) return 'Шарыпово';
  if (!normalized) return '';
  return normalized.charAt(0).toLocaleUpperCase('ru-RU') + normalized.slice(1).toLocaleLowerCase('ru-RU');
}
