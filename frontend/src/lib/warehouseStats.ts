import type { Catalog } from '@spec-met-mash/catalog';

const warehouseDefinitions = [
  { city: 'Екатеринбург', match: /екатеринбург/i },
  { city: 'Подольск', match: /подольск/i },
  { city: 'Шарыпово', match: /шарыпово/i },
] as const;

export type WarehouseStats = {
  city: string;
  positionCount: number;
  tonnage: number | null;
  pieceCount: number;
};

export function buildWarehouseStats(catalog: Catalog): WarehouseStats[] {
  return warehouseDefinitions.map(({ city, match }) => {
    const productIds = new Set<string>();
    const tonneLotsByCategory = new Map<string, number[]>();
    let tonnage = 0;
    let pieceCount = 0;

    catalog.products.forEach((product) => {
      product.lots.forEach((lot) => {
        if (!match.test(lot.location)) return;

        productIds.add(product.id);
        if (lot.quantityValue === null) return;
        if (lot.quantityUnit === 'ton') {
          tonnage += lot.quantityValue;
          const categoryValues = tonneLotsByCategory.get(product.categorySlug) ?? [];
          categoryValues.push(lot.quantityValue);
          tonneLotsByCategory.set(product.categorySlug, categoryValues);
        }
        if (lot.quantityUnit === 'piece') pieceCount += lot.quantityValue;
      });
    });

    const hasMixedScale = [...tonneLotsByCategory.values()].some(
      (values) => values.some((value) => value > 100) && values.some((value) => value < 10),
    );

    return {
      city,
      positionCount: productIds.size,
      tonnage: hasMixedScale ? null : tonnage,
      pieceCount,
    };
  });
}
