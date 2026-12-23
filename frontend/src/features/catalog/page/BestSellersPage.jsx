import { useEffect } from "react";
import { useAppDispatch, useAppSelector } from "../../../app/hooks";
import { fetchAllBestSellers } from "../state/catalogSlice";
import RankedProductsFilters from "../components/RankedProductsFilters";
import ProductCollection from "../components/ProductCollection";

export default function BestSellersPage() {
  const dispatch = useAppDispatch();
  const { allBestSellers, allBestSellersFallback, allBestSellersStatus, allBestSellersError } =
    useAppSelector((state) => state.catalog);

  useEffect(() => {
    const controller = new AbortController();
    dispatch(fetchAllBestSellers(undefined, { signal: controller.signal }));
    return () => controller.abort();
  }, [dispatch]);

  return (
    <ProductCollection
      variant="best-sellers"
      page
      products={allBestSellers}
      fallback={allBestSellersFallback}
      status={allBestSellersStatus}
      error={allBestSellersError}
      onRetry={() => dispatch(fetchAllBestSellers())}
      renderContent={(products) => (
        <RankedProductsFilters
          products={products}
          fallback={allBestSellersFallback}
          metricLabel="sold"
          fallbackLabel="Handpicked"
        />
      )}
    />
  );
}
