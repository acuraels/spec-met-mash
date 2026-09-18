import { withBase } from './paths';

const imageByCategory: Record<string, string> = {
  'kotelnye-truby': 'slide3.jpg',
  'besshovnye-truby': 'slide3.jpg',
  'listovoy-prokat': 'slide1.jpg',
  'sortovoy-metalloprokat': 'slide2.jpg',
};

const imageBySlug: Record<string, string> = {
  'truba-60x6-st-12x1mf-tu-14-3r-55-2001': 'truba60x6.jpg',
  'balka-16dk2-heb-160-en-10034-s275j0-1-0143-en-10025-2': 'balka.jpg',
  'kvadrat-250-mm-stal-10g2': 'kvadrat.jpg',
  'truba-48x6-st-12x1mf-tu-14-3r-55-2001': '48х6st12x1mf.jpg',
  'truba-273x25-st-20-tu-14-3r-55-2001': '273х25st20.jpg',
  'list-100-mm-st-3sp-gost-19903-2015-st3sp5-sv': 'list100mm.jpg',
};

export function getProductImage(slug: string, categorySlug: string): string {
  return withBase(imageBySlug[slug] ?? imageByCategory[categorySlug] ?? 'slide1.jpg');
}

export function hasSpecificProductImage(slug: string): boolean {
  return slug in imageBySlug;
}
