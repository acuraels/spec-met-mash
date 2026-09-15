import { ArrowUpRight, Check, ChevronDown, Search, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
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
  hasStock: boolean;
  location: string;
};

type Category = { name: string; slug: string; count: number };

type Props = {
  products: SearchProduct[];
  categories: Category[];
  baseUrl: string;
  initialCategory?: string;
  categoryRoutes?: boolean;
  totalProductCount?: number;
};

const PAGE_SIZE = 36;

export default function CatalogSearch({
  products,
  categories,
  baseUrl,
  initialCategory = 'all',
  categoryRoutes = false,
  totalProductCount = products.length,
}: Props) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState(initialCategory);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  useEffect(() => {
    const searchParams = new URLSearchParams(window.location.search);
    const initialQuery = searchParams.get('q');
    const initialCategory = searchParams.get('category');
    if (initialQuery) setQuery(initialQuery);
    if (!categoryRoutes && initialCategory && categories.some((item) => item.slug === initialCategory)) {
      setCategory(initialCategory);
    }
  }, [categories, categoryRoutes]);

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
  const selectCategory = (slug: string) => {
    if (!categoryRoutes) {
      setCategory(slug);
      return;
    }

    window.location.assign(slug === 'all' ? `${baseUrl}catalog/` : `${baseUrl}catalog/${slug}/`);
  };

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

        <div className="catalog-category-select">
          <span>Раздел</span>
          <CategoryDropdown
            value={category}
            onChange={selectCategory}
            options={[
              { name: 'Все разделы', slug: 'all', count: totalProductCount },
              ...categories,
            ]}
          />
        </div>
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
                    <td><strong className="availability-quantity">{product.hasStock && <i aria-hidden="true" />}{product.quantity}</strong><span>{product.location}</span></td>
                    <td><strong>{product.price}</strong><span className="price-vat-label">Цена с НДС</span></td>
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
                  <div><dt>Количество</dt><dd className="availability-quantity">{product.hasStock && <i aria-hidden="true" />}{product.quantity}</dd></div>
                  <div><dt>Цена</dt><dd><strong>{product.price}</strong><small className="price-vat-label">Цена с НДС</small></dd></div>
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

type CategoryDropdownProps = {
  value: string;
  onChange: (value: string) => void;
  options: Category[];
};

function CategoryDropdown({ value, onChange, options }: CategoryDropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const selectedIndex = Math.max(0, options.findIndex((option) => option.slug === value));
  const selected = options[selectedIndex];

  useEffect(() => {
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setIsOpen(false);
    };

    document.addEventListener('pointerdown', closeOnOutsideClick);
    return () => document.removeEventListener('pointerdown', closeOnOutsideClick);
  }, []);

  const choose = (slug: string) => {
    onChange(slug);
    setIsOpen(false);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'Escape') {
      setIsOpen(false);
      return;
    }

    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const direction = event.key === 'ArrowDown' ? 1 : -1;
      const nextIndex = (selectedIndex + direction + options.length) % options.length;
      choose(options[nextIndex].slug);
    }
  };

  return (
    <div className={`category-dropdown${isOpen ? ' open' : ''}`} ref={rootRef}>
      <button
        className="category-dropdown-trigger"
        type="button"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((open) => !open)}
        onKeyDown={handleKeyDown}
      >
        <span>{selected.name} ({selected.count})</span>
        <ChevronDown size={19} aria-hidden="true" />
      </button>

      {isOpen && (
        <div className="category-dropdown-menu" role="listbox" aria-label="Раздел каталога">
          {options.map((option) => (
            <button
              type="button"
              role="option"
              aria-selected={option.slug === value}
              className={option.slug === value ? 'selected' : undefined}
              onClick={() => choose(option.slug)}
              key={option.slug}
            >
              <span>{option.name}</span>
              <small>{option.count}</small>
              <Check size={17} aria-hidden="true" />
            </button>
          ))}
        </div>
      )}
    </div>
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
