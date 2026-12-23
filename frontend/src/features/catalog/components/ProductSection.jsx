import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import { BestSellerCard } from "./BestSellers";

export default function ProductSection({
  title,
  subtitle,
  products = [],
  type,
  limit,
  viewAllLink,
  loading = false,
  emptyMessage = "No products are available right now.",
  error,
  onRetry,
  id,
  className = "",
  gridClassName = "",
  cardFallback = false,
  metricLabel = "sold",
  fallbackLabel = "Handpicked",
}) {
  const visibleProducts = limit === undefined ? products : products.slice(0, limit);
  const headingId = id ? `${id}-title` : `${type}-title`;
  const isCollectionSection = type === "all-products" || type === "featured";
  const sectionClassName = [
    isCollectionSection ? "catalog-section all-products-section" : "best-sellers",
    type === "trending" ? "trending-section" : "",
    className,
  ].filter(Boolean).join(" ");

  return (
    <section
      id={id}
      className={sectionClassName}
      data-product-section-type={type}
      aria-labelledby={headingId}
    >
      <div className="best-sellers__heading">
        <div>
          <p className="eyebrow typography-body"><span />{type === "best-sellers"
            ? "PROVEN PICKS"
            : type === "trending"
              ? "POPULAR RIGHT NOW"
              : "THE COMPLETE COLLECTION"}</p>
          <h2 id={headingId} className="typography-h2">{title}</h2>
          {subtitle && (
            <p className="section-heading__copy typography-body">{subtitle}</p>
          )}
        </div>
        {viewAllLink && (
          <Link className="best-sellers__view-all" to={viewAllLink}>
            View all <ArrowRight size={16} />
          </Link>
        )}
      </div>

      {loading ? (
        <div
          className={`best-sellers__grid ${gridClassName}`.trim()}
          aria-label={`Loading ${type || "products"}`}
        >
          {Array.from({ length: limit ?? 5 }, (_, index) => (
            <div className="best-seller-skeleton" key={index} />
          ))}
        </div>
      ) : error ? (
        <div className="state-card state-card--error" role="alert">
          <p className="typography-body">{error}</p>
          {onRetry && (
            <button
              className="button button--outline typography-button"
              type="button"
              onClick={onRetry}
            >
              Try again
            </button>
          )}
        </div>
      ) : visibleProducts.length ? (
        <div className={`best-sellers__grid ${gridClassName}`.trim()}>
          {visibleProducts.map((product) => (
            <BestSellerCard
              key={product.id}
              product={product}
              fallback={cardFallback}
              metricLabel={metricLabel}
              fallbackLabel={
                typeof fallbackLabel === "function"
                  ? fallbackLabel(product)
                  : fallbackLabel
              }
            />
          ))}
        </div>
      ) : (
        <div className="state-card">
          <p className="typography-body">{emptyMessage}</p>
        </div>
      )}
    </section>
  );
}
