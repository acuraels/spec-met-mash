import type { PriceUnit } from '@spec-met-mash/catalog';

const priceUnitSuffix: Record<PriceUnit, string> = {
  ton: '/т',
  piece: '/шт',
  meter: '/м',
  other: '',
};

const priceFormatter = new Intl.NumberFormat('ru-RU');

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
