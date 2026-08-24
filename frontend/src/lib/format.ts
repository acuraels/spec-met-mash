export function formatPrice(value: number | null): string {
  if (value === null) return 'По запросу';
  return `${new Intl.NumberFormat('ru-RU').format(value)} ₽`;
}

export function formatPriceRange(min: number | null, max: number | null): string {
  if (min === null || max === null) return 'Цена по запросу';
  if (min === max) return formatPrice(min);
  return `${formatPrice(min)} – ${formatPrice(max)}`;
}
