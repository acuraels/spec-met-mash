export type PriceUnit = 'ton' | 'piece' | 'meter' | 'other';

export type CatalogLot = {
  row: number;
  quantity: string;
  length: string;
  price: number | null;
  priceText: string;
  priceUnit: PriceUnit;
  location: string;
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
  updatedLabel: string;
  sheetName: string;
};
