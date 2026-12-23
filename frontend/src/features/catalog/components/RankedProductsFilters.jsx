import { useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { BestSellerCard } from "./BestSellers";
import { gradeLabels } from "../../../shared/format";

const defaultFilterFields = [
  ["brand", "Brand"],
  ["ramGB", "RAM"],
  ["storageGB", "Storage"],
  ["processor", "Processor"],
  ["grade", "Condition"],
  ["category", "Category"],
];

function optionValues(products, field) {
  const values = products.flatMap((product) => {
    if (field === "category") return (product.categories || []).map(({ name }) => name);
    if (field === "grade") return product.refurbishmentGrade ? [product.refurbishmentGrade] : [];
    return product[field] === null || product[field] === undefined ? [] : [String(product[field])];
  });
  return [...new Set(values)].sort((left, right) =>
    left.localeCompare(right, undefined, { numeric: true })
  );
}

function fieldOptionLabel(field, value) {
  if (field === "availability") return value === "in-stock" ? "In stock" : value;
  if (field === "popularity") {
    return value === "best-seller" ? "Best Seller" : value === "trending" ? "Trending" : value;
  }
  if (field === "ramGB") return `${value} GB RAM`;
  if (field === "storageGB") return `${value} GB Storage`;
  if (field === "grade") return gradeLabels[value] || value;
  return value;
}

export default function RankedProductsFilters({
  products = [],
  fallback,
  metricLabel,
  fallbackLabel,
  externalSelected,
  externalOptions,
  externalSort,
  externalCount,
  externalTotal,
  onExternalToggle,
  onExternalClear,
  onExternalSort,
  onApply,
  priceRange,
  onPriceChange,
  filterFields = defaultFilterFields,
  sortOptions,
  pagination,
  onPageChange,
  filterError,
}) {
  const [selected, setSelected] = useState({});
  const [openSections, setOpenSections] = useState({
    brand: true,
    ramGB: true,
    storageGB: false,
    processor: false,
    grade: true,
    category: false,
  });
  const [brandSearch, setBrandSearch] = useState("");
  const [localSortBy, setLocalSortBy] = useState("default");
  const selectedValues = externalSelected || selected;
  const sortBy = externalSort ?? localSortBy;
  const isExternal = Boolean(externalSelected);

  const availableOptions = useMemo(() => {
    return filterFields.reduce((accumulator, [field]) => {
      accumulator[field] = externalOptions?.[field] || optionValues(products, field);
      return accumulator;
    }, {});
  }, [externalOptions, filterFields, products]);

  const filtered = useMemo(() => {
    let result = isExternal ? products : products.filter((product) => {
      return Object.entries(selectedValues).every(([field, values]) => {
        if (!values || values.length === 0) return true;
        if (field === "category") {
          const names = (product.categories || []).map(({ name }) => name);
          return values.some((value) => names.includes(value));
        }
        if (field === "grade") {
          return values.includes(product.refurbishmentGrade);
        }
        return values.includes(String(product[field]));
      });
    });

    if (sortBy === "price-asc" || sortBy === "price_asc") {
      result = [...result].sort((a, b) => Number(a.price) - Number(b.price));
    } else if (sortBy === "price-desc" || sortBy === "price_desc") {
      result = [...result].sort((a, b) => Number(b.price) - Number(a.price));
    } else if (sortBy === "ram-desc") {
      result = [...result].sort((a, b) => (Number(b.ramGB) || 0) - (Number(a.ramGB) || 0));
    }

    return result;
  }, [isExternal, products, selectedValues, sortBy]);

  function toggleSection(field) {
    setOpenSections((prev) => ({ ...prev, [field]: !prev[field] }));
  }

  function toggleFilter(field, value) {
    if (onExternalToggle) {
      onExternalToggle(field, value);
      return;
    }
    setSelected((current) => {
      const active = current[field] || [];
      const next = active.includes(value)
        ? active.filter((item) => item !== value)
        : [...active, value];
      return { ...current, [field]: next };
    });
  }

  function clearAll() {
    if (onExternalClear) {
      onExternalClear();
      return;
    }
    setSelected({});
    setBrandSearch("");
  }

  const activeCount = Object.values(selectedValues).reduce(
    (sum, values) => sum + (values?.length || 0),
    0
  ) + Number(Boolean(priceRange?.min || priceRange?.max));

  return (
    <div className="ranked-filter-layout">
      {/* Sidebar Filter Panel */}
      <aside className="ranked-filter-sidebar" aria-label="Filter products">
        <div className="ranked-filter-sidebar__header">
          <div className="ranked-filter-sidebar__title">
            <SlidersHorizontal size={17} />
            <span>Filters</span>
            {activeCount > 0 && <span className="ranked-filter-badge">{activeCount}</span>}
          </div>
          {activeCount > 0 && (
            <button
              className="ranked-filter-clear-btn typography-button"
              type="button"
              onClick={clearAll}
            >
              <RotateCcw size={12} /> Clear all
            </button>
          )}
        </div>
        {filterError && (
          <p className="filter-error typography-body" role="status">{filterError}</p>
        )}

        <div className="ranked-filter-groups">
          {filterFields.map(([field, label]) => {
            let options = availableOptions[field] || [];
            if (options.length === 0 && field !== "price") return null;

            if (field === "brand" && brandSearch.trim()) {
              options = options.filter((option) => {
                const value = typeof option === "string" ? option : option.value;
                return value.toLowerCase().includes(brandSearch.toLowerCase());
              });
            }

            const activeValues = selectedValues[field] || [];
            const isOpen = openSections[field] ?? false;

            return (
              <div className="ranked-filter-group" key={field}>
                <button
                  type="button"
                  className="ranked-filter-group__header typography-button"
                  onClick={() => toggleSection(field)}
                  aria-expanded={isOpen}
                >
                  <span className="ranked-filter-group__label">
                    {label}
                    {activeValues.length > 0 && (
                      <span className="ranked-filter-group__count">
                        ({activeValues.length})
                      </span>
                    )}
                  </span>
                  {isOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                </button>

                {isOpen && (
                  <div className="ranked-filter-group__content">
                    {field === "brand" && (availableOptions[field]?.length || 0) > 4 && (
                      <div className="ranked-filter-search">
                        <Search size={14} />
                        <input
                          type="text"
                          placeholder="Search brands..."
                          value={brandSearch}
                          onChange={(e) => setBrandSearch(e.target.value)}
                         className="typography-field"/>
                        {brandSearch && (
                          <button
                            type="button"
                            onClick={() => setBrandSearch("")}
                            className="ranked-filter-search__clear typography-button"
                          >
                            <X size={12} />
                          </button>
                        )}
                      </div>
                    )}

                    {field === "price" ? (
                      <div className="ranked-filter-options">
                        <label className="ranked-filter-option typography-label">
                          <span>Minimum price</span>
                          <input
                            type="number"
                            min="0"
                            value={priceRange?.min || ""}
                            onChange={(event) => onPriceChange("min", event.target.value)}
                            className="typography-field"
                          />
                        </label>
                        <label className="ranked-filter-option typography-label">
                          <span>Maximum price</span>
                          <input
                            type="number"
                            min="0"
                            value={priceRange?.max || ""}
                            onChange={(event) => onPriceChange("max", event.target.value)}
                            className="typography-field"
                          />
                        </label>
                      </div>
                    ) : (
                    <div className="ranked-filter-options">
                      {options.map((option) => {
                        const value = typeof option === "string" ? option : option.value;
                        const checked = activeValues.includes(value);
                        const count = typeof option === "object"
                          ? option.count
                          : products.filter((p) => {
                          if (field === "category") {
                            return (p.categories || []).some((c) => c.name === value);
                          }
                          if (field === "grade") {
                            return p.refurbishmentGrade === value;
                          }
                          return String(p[field]) === value;
                        }).length;

                        return (
                          <label key={value} className="ranked-filter-option typography-label">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleFilter(field, value)}
                             className="typography-field"/>
                            <span className="ranked-filter-option__name">
                              {typeof option === "object" && option.label
                                ? option.label
                                : fieldOptionLabel(field, value)}
                            </span>
                            <span className="ranked-filter-option__count">{count}</span>
                          </label>
                        );
                      })}
                    </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
        {onApply && (
          <button
            className="button button--primary button--full typography-button"
            type="button"
            onClick={onApply}
          >
            Apply filters
          </button>
        )}
      </aside>

      {/* Main Results Column */}
      <section className="ranked-filter-results">
        <div className="ranked-filter-toolbar">
          <div className="ranked-filter-count">
            Showing <strong className="typography-strong">{externalCount ?? filtered.length}</strong> of {externalTotal ?? products.length} laptops
            {activeCount > 0 && <span> (Filtered)</span>}
          </div>

          <div className="ranked-filter-sort">
            <label htmlFor="ranked-sort-select" className="typography-label">Sort by:</label>
            <select
              id="ranked-sort-select"
              value={sortBy}
              onChange={(e) => {
                if (onExternalSort) onExternalSort(e.target.value);
                else setLocalSortBy(e.target.value);
              }}
             className="typography-field">
              {(sortOptions || [
                ["default", "Ranked (Best Volume)"],
                ["price-asc", "Price: Low to High"],
                ["price-desc", "Price: High to Low"],
                ["ram-desc", "RAM: Highest First"],
              ]).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Active Filter Pills Bar */}
        {activeCount > 0 && (
          <div className="ranked-active-pills">
            {Object.entries(selectedValues).map(([field, values]) =>
              values.map((val) => (
                <button
                  key={`${field}-${val}`}
                  type="button"
                  className="ranked-pill typography-button"
                  onClick={() => toggleFilter(field, val)}
                  title="Remove filter"
                >
                  <span>
                    {availableOptions[field]?.find((option) =>
                      (typeof option === "string" ? option : option.value) === val
                    )?.label || fieldOptionLabel(field, val)}
                  </span>
                  <X size={12} />
                </button>
              ))
            )}
            <button
              type="button"
              className="ranked-pill ranked-pill--clear typography-button"
              onClick={clearAll}
            >
              Clear All
            </button>
          </div>
        )}

        {/* Product Cards Grid */}
        {filtered.length === 0 ? (
          <div className="ranked-filter-empty">
            <div className="state-card">
              <h3 className="typography-h3">No laptops match your filters</h3>
              <p className="typography-body">Try unchecking some filters or reset to see all available models.</p>
              <button
                className="button button--primary typography-button"
                type="button"
                onClick={clearAll}
              >
                Clear all filters
              </button>
            </div>
          </div>
        ) : (
          <div className="ranked-products-grid">
            {filtered.map((product) => (
              <BestSellerCard
                key={product.id}
                product={product}
                fallback={fallback}
                metricLabel={metricLabel}
                fallbackLabel={fallbackLabel}
              />
            ))}
          </div>
        )}
        {pagination?.pages > 1 && (
          <nav className="pagination" aria-label="Catalog pages">
            <button
              type="button"
              disabled={pagination.page <= 1}
              onClick={() => onPageChange(pagination.page - 1)}
              className="typography-button"
            >
              Previous
            </button>
            <span>Page <strong className="typography-strong">{pagination.page}</strong> of {pagination.pages}</span>
            <button
              type="button"
              disabled={pagination.page >= pagination.pages}
              onClick={() => onPageChange(pagination.page + 1)}
              className="typography-button"
            >
              Next
            </button>
          </nav>
        )}
      </section>
    </div>
  );
}
