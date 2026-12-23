import { useEffect } from "react";
import { useAppDispatch, useAppSelector } from "../../../app/hooks";
import { fetchAllTrending } from "../state/catalogSlice";
import RankedProductsFilters from "../components/RankedProductsFilters";
import ProductCollection from "../components/ProductCollection";

export default function TrendingPage() {
  const dispatch = useAppDispatch();
  const { allTrending, allTrendingFallback, allTrendingStatus, allTrendingError } =
    useAppSelector((state) => state.catalog);

  useEffect(() => {
    const controller = new AbortController();
    dispatch(fetchAllTrending(undefined, { signal: controller.signal }));
    return () => controller.abort();
  }, [dispatch]);

  return (
    <ProductCollection
      variant="trending"
      page
      products={allTrending}
      fallback={allTrendingFallback}
      status={allTrendingStatus}
      error={allTrendingError}
      onRetry={() => dispatch(fetchAllTrending())}
      renderContent={(products) => (
        <RankedProductsFilters
          products={products}
          fallback={allTrendingFallback}
          metricLabel="orders"
          fallbackLabel="Trending"
        />
      )}
    />
  );
}
