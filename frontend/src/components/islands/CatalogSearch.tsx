import { ArrowUpRight, Search, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { normalizeSearch } from '@spec-met-mash/catalog/normalize';

export type SearchProduct = {
  slug: string;
  name: string;
  category: string;
  categorySlug: string;
  size: string;
  steelGrade: string;
  standards: string[];
  searchText: string;
  price: string;
  quantity: string;
  location: string;
};

type Category = { name: string; slug: string; count: number };

type Props = {
  products: SearchProduct[];
  categories: Category[];
  baseUrl: string;
};

const PAGE_SIZE = 36;

export default function CatalogSearch({ products, categories, baseUrl }: Props) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  useEffect(() => {
    const searchParams = new URLSearchParams(window.location.search);
    const initialQuery = searchParams.get('q');
    const initialCategory = searchParams.get('category');
    if (initialQuery) setQuery(initialQuery);
    if (initialCategory && categories.some((item) => item.slug === initialCategory)) {
      setCategory(initialCategory);
    }
  }, [categories]);

  const filtered = useMemo(() => {
    const normalizedQuery = normalizeSearch(query);
    const terms = normalizedQuery.split(' ').filter(Boolean);

    return products.filter((product) => {
      const matchesCategory = category === 'all' || product.categorySlug === category;
      const matchesQuery = terms.every((term) => product.searchText.includes(term));
      return matchesCategory && matchesQuery;
    });
  }, [category, products, query]);

  useEffect(() => setVisibleCount(PAGE_SIZE), [query, category]);

  const visibleProducts = filtered.slice(0, visibleCount);
  const productHref = (slug: string) => `${baseUrl}catalog/${slug}/`;

  return (
    <section className="catalog-browser" aria-label="Поиск по каталогу">
      <div className="catalog-toolbar">
        <label className="catalog-search-field">
          <span className="sr-only">Поиск продукции</span>
          <Search size={22} aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Например: 60х6 12Х1МФ или ГОСТ 8732-78"
          />
          {query && (
            <button type="button" onClick={() => setQuery('')} aria-label="Очистить поиск">
              <X size={19} aria-hidden="true" />
            </button>
          )}
        </label>

        <label className="catalog-category-select">
          <span>Раздел</span>
          <select value={category} onChange={(event) => setCategory(event.target.value)}>
            <option value="all">Все разделы ({products.length})</option>
            {categories.map((item) => (
              <option value={item.slug} key={item.slug}>{item.name} ({item.count})</option>
            ))}
          </select>
        </label>
      </div>

      <div className="catalog-result-meta" aria-live="polite">
        <strong>{filtered.length}</strong>
        <span>{resultWord(filtered.length)}</span>
      </div>

      {filtered.length > 0 ? (
        <>
          <div className="catalog-table-wrap">
            <table className="catalog-table">
              <thead>
                <tr>
                  <th>Наименование</th>
                  <th>Характеристики</th>
                  <th>Количество</th>
                  <th>Цена</th>
                  <th><span className="sr-only">Открыть</span></th>
                </tr>
              </thead>
              <tbody>
                {visibleProducts.map((product) => (
                  <tr key={product.slug}>
                    <td>
                      <a className="catalog-product-link" href={productHref(product.slug)}>{product.name}</a>
                      <span>{product.category}</span>
                    </td>
                    <td>
                      <strong>{[product.size, product.steelGrade].filter(Boolean).join(' · ') || 'См. наименование'}</strong>
                      <span>{product.standards.join(', ') || product.location}</span>
                    </td>
                    <td><strong>{product.quantity || 'Уточнить'}</strong><span>{product.location}</span></td>
                    <td><strong>{product.price}</strong><span>по данным прайса</span></td>
                    <td><a className="icon-link" href={productHref(product.slug)} aria-label={`Открыть ${product.name}`}><ArrowUpRight aria-hidden="true" /></a></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="catalog-mobile-list">
            {visibleProducts.map((product) => (
              <article className="product-card" key={product.slug}>
                <p>{product.category}</p>
                <h2><a href={productHref(product.slug)}>{product.name}</a></h2>
                <dl>
                  <div><dt>Характеристики</dt><dd>{[product.size, product.steelGrade, ...product.standards].filter(Boolean).join(' · ') || 'Указаны в наименовании'}</dd></div>
                  <div><dt>Количество</dt><dd>{product.quantity || 'Уточнить'}</dd></div>
                  <div><dt>Цена</dt><dd>{product.price}</dd></div>
                </dl>
                <a className="text-link" href={productHref(product.slug)}>Подробнее <ArrowUpRight size={17} aria-hidden="true" /></a>
              </article>
            ))}
          </div>

          {visibleCount < filtered.length && (
            <div className="load-more">
              <button className="button button-secondary" type="button" onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}>
                Показать ещё
              </button>
            </div>
          )}
        </>
      ) : (
        <div className="catalog-empty">
          <h2>Ничего не найдено</h2>
          <p>Проверьте размер, марку стали или номер ГОСТ/ТУ.</p>
          <button className="button button-secondary" type="button" onClick={() => { setQuery(''); setCategory('all'); }}>
            Сбросить фильтры
          </button>
        </div>
      )}
    </section>
  );
}

function resultWord(value: number) {
  const remainder100 = value % 100;
  const remainder10 = value % 10;
  if (remainder100 >= 11 && remainder100 <= 14) return 'позиций';
  if (remainder10 === 1) return 'позиция';
  if (remainder10 >= 2 && remainder10 <= 4) return 'позиции';
  return 'позиций';
}
