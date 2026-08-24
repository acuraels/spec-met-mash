export type CatalogLot = {
  row: number;
  quantity: string;
  length: string;
  price: number | null;
  priceText: string;
  priceUnit: 'ton' | 'piece' | 'other';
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
