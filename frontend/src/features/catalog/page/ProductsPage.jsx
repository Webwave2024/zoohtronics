import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useAppDispatch, useAppSelector } from "../../../app/hooks";
import {
  clearCatalogQuery,
  fetchFilters,
  fetchProducts,
  setCatalogPage,
  setCatalogQuery,
} from "../state/catalogSlice";
import ProductCollection from "../components/ProductCollection";
import RankedProductsFilters from "../components/RankedProductsFilters";

const gradeLabels = {
  LIKE_NEW: "Like new",
  EXCELLENT: "Excellent",
  GOOD: "Good",
  FAIR: "Fair",
};

const productFilterFields = [
  ["availability", "Availability"],
  ["popularity", "Popularity"],
  ["brand", "Brand"],
  ["ramGB", "RAM"],
  ["storageGB", "Storage"],
  ["processor", "Processor"],
  ["grade", "Condition"],
  ["category", "Category"],
  ["price", "Price Range"],
];

function parseList(value = "") {
  return value ? value.split(",").filter(Boolean) : [];
}

export default function ProductsPage() {
  const dispatch = useAppDispatch();
  const [searchParams] = useSearchParams();
  const {
    products,
    pagination,
    filters,
    query,
    productsStatus,
    filtersStatus,
    productsError,
    filtersError,
  } = useAppSelector((state) => state.catalog);
  const [draft, setDraft] = useState(() => ({
    brands: parseList(query.brands || query.brand),
    popularity: parseList(query.popularity),
    ramGB: parseList(query.ramGB),
    storageGB: parseList(query.storageGB),
    processors: parseList(query.processors),
    categories: parseList(query.categories || query.category),
    grades: parseList(query.grades || query.grade),
    inStock: query.inStock === "true",
    minPrice: query.minPrice ?? "",
    maxPrice: query.maxPrice ?? "",
    sort: query.sort || "newest",
  }));

  useEffect(() => {
    const urlQuery = {};
    if (searchParams.has("brands")) urlQuery.brands = searchParams.get("brands");
    if (searchParams.has("categories")) urlQuery.categories = searchParams.get("categories");
    if (searchParams.has("minPrice")) urlQuery.minPrice = Number(searchParams.get("minPrice"));
    if (searchParams.has("maxPrice")) urlQuery.maxPrice = Number(searchParams.get("maxPrice"));
    if (searchParams.has("search")) urlQuery.search = searchParams.get("search");
    if (Object.keys(urlQuery).length > 0) {
      dispatch(setCatalogQuery(urlQuery));
    }
  }, [searchParams, dispatch]);

  useEffect(() => {
    setDraft({
      brands: parseList(query.brands || query.brand),
      popularity: parseList(query.popularity),
      ramGB: parseList(query.ramGB),
      storageGB: parseList(query.storageGB),
      processors: parseList(query.processors),
      categories: parseList(query.categories || query.category),
      grades: parseList(query.grades || query.grade),
      inStock: query.inStock === "true",
      minPrice: query.minPrice ?? "",
      maxPrice: query.maxPrice ?? "",
      sort: query.sort || "newest",
    });

  }, [query]);

  useEffect(() => {
    const controller = new AbortController();
    dispatch(fetchFilters(undefined, { signal: controller.signal }));
    return () => controller.abort();
  }, [dispatch]);

  useEffect(() => {
    const controller = new AbortController();
    dispatch(fetchProducts({ ...query, pageSize: 12 }, { signal: controller.signal }));
    return () => controller.abort();
  }, [dispatch, query]);

  function applyFilters() {
    dispatch(setCatalogQuery({
      brands: draft.brands.join(","),
      popularity: draft.popularity.join(","),
      ramGB: draft.ramGB.join(","),
      storageGB: draft.storageGB.join(","),
      processors: draft.processors.join(","),
      categories: draft.categories.join(","),
      grades: draft.grades.join(","),
      inStock: draft.inStock ? "true" : "",
      minPrice: draft.minPrice === "" ? "" : Number(draft.minPrice),
      maxPrice: draft.maxPrice === "" ? "" : Number(draft.maxPrice),
      sort: draft.sort,
    }));
  }

  function resetFilters() {
    setDraft({
      brands: [],
      popularity: [],
      ramGB: [],
      storageGB: [],
      processors: [],
      categories: [],
      grades: [],
      inStock: false,
      minPrice: "",
      maxPrice: "",
      sort: "newest",
    });
    dispatch(clearCatalogQuery());
  }

  return (
    <ProductCollection
      variant="all-products"
      page
      pageClassName="products-page"
      products={products}
      status={
        productsStatus === "loading" || (filtersStatus === "loading" && !filters)
          ? "loading"
          : productsStatus
      }
      error={productsError}
      count={pagination?.total}
      onRetry={() => dispatch(fetchProducts({ ...query, pageSize: 12 }))}
      renderContent={(collectionProducts) => (
        <RankedProductsFilters
          products={collectionProducts}
          fallback
          metricLabel="sold"
          fallbackLabel="Available now"
          externalSelected={{
            availability: draft.inStock ? ["in-stock"] : [],
            popularity: draft.popularity,
            brand: draft.brands,
            ramGB: draft.ramGB,
            storageGB: draft.storageGB,
            processor: draft.processors,
            grade: draft.grades,
            category: draft.categories,
          }}
          externalOptions={{
            availability: [{ value: "in-stock", label: "In stock" }],
            popularity: [
              { value: "best-seller", label: "Best Seller" },
              { value: "trending", label: "Trending" },
            ],
            brand: (filters?.brands || []).map(({ name, count }) => ({ value: name, label: name, count })),
            ramGB: (filters?.ram || []).map(({ value, count }) => ({ value: String(value), label: `${value} GB`, count })),
            storageGB: (filters?.storage || []).map(({ value, count }) => ({ value: String(value), label: `${value} GB`, count })),
            processor: (filters?.processors || []).map(({ value, count }) => ({ value, label: value, count })),
            grade: (filters?.grades || []).map(({ value, count }) => ({ value, label: gradeLabels[value] || value, count })),
            category: (filters?.categories || []).map(({ slug, name, count }) => ({ value: slug, label: name, count })),
          }}
          externalSort={draft.sort}
          externalCount={collectionProducts.length}
          externalTotal={pagination?.total}
          onExternalToggle={(field, value) => {
            if (field === "availability") {
              setDraft((current) => ({ ...current, inStock: value === "in-stock" }));
              return;
            }
            const draftField = {
              popularity: "popularity",
              brand: "brands",
              ramGB: "ramGB",
              storageGB: "storageGB",
              processor: "processors",
              grade: "grades",
              category: "categories",
            }[field];
            setDraft((current) => ({
              ...current,
              [draftField]: current[draftField].includes(value)
                ? current[draftField].filter((item) => item !== value)
                : [...current[draftField], value],
            }));
          }}
          onExternalClear={resetFilters}
          onExternalSort={(sort) => {
            setDraft((current) => ({ ...current, sort }));
            dispatch(setCatalogQuery({ sort }));
          }}
          onApply={applyFilters}
          priceRange={{ min: draft.minPrice, max: draft.maxPrice }}
          onPriceChange={(field, value) =>
            setDraft((current) => ({
              ...current,
              [field === "min" ? "minPrice" : "maxPrice"]: value,
            }))
          }
          filterFields={productFilterFields}
          sortOptions={[
            ["newest", "Sort: newest"],
            ["price_asc", "Sort: price low to high"],
            ["price_desc", "Sort: price high to low"],
          ]}
          pagination={pagination}
          onPageChange={(page) => dispatch(setCatalogPage(page))}
          filterError={filtersError}
        />
      )}
    />
  );
}
