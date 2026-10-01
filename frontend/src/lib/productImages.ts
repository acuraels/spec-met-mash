import { withBase } from './paths';

const imageByCategory: Record<string, string> = {
  'kotelnye-truby': 'slide3.jpg',
  'besshovnye-truby': 'slide3.jpg',
  'elektrosvarnye-truby': 'slide3.jpg',
  'profilnye-truby': 'slide3.jpg',
  'listovoy-prokat': 'slide1.jpg',
  'lenta-i-polosa': 'slide1.jpg',
  'sortovoy-metalloprokat': 'slide2.jpg',
};

const imageBySlug: Record<string, string> = {
  'truba-60x6-st-12x1mf-2': 'truba60x6.jpg',
  'balka-heb-160': 'balka.jpg',
  'kvadrat-250-mm-10g2': 'kvadrat.jpg',
  'truba-48x6-st-12x1mf': '48х6st12x1mf.jpg',
  'truba-273x25-st-20-2': '273х25st20.jpg',
  'list-100-mm-st-3sp': 'list100mm.jpg',
};

export function getProductImage(slug: string, categorySlug: string): string {
  return withBase(imageBySlug[slug] ?? imageByCategory[categorySlug] ?? 'slide1.jpg');
}

export function hasSpecificProductImage(slug: string): boolean {
  return slug in imageBySlug;
}
