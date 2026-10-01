export type PriceUnit = 'ton' | 'piece' | 'meter' | 'kilogram' | 'other';
export type StockStatus = 'in_stock' | 'on_order';

export type CatalogLot = {
  row: number;
  quantity: string;
  quantityValue: number | null;
  quantityUnit: PriceUnit;
  length: string;
  price: number | null;
  priceText: string;
  priceUnit: PriceUnit;
  location: string;
  status: StockStatus;
  note: string;
};

export type CatalogProduct = {
  id: string;
  slug: string;
  name: string;
  category: string;
  categorySlug: string;
  size: string;
  steelGrade: string;
  standards: string[];
  searchText: string;
  priceMin: number | null;
  priceMax: number | null;
  priceUnit: PriceUnit;
  quantityTotal: number | null;
  quantityUnit: PriceUnit;
  status: StockStatus;
  lots: CatalogLot[];
};

export type CatalogCategory = {
  name: string;
  slug: string;
  count: number;
};

export type Catalog = {
  products: CatalogProduct[];
  categories: CatalogCategory[];
  sourceFile: string;
  updatedAt: string;
  updatedLabel: string;
  sheetName: string;
};
