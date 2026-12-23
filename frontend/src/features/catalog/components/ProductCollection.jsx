import { ArrowLeft, ArrowRight, Flame } from "lucide-react";
import { Link } from "react-router-dom";
import { BestSellerCard } from "./BestSellers";

const collectionConfig = {
  "all-products": {
    eyebrow: "THE COMPLETE COLLECTION",
    title: "All Products",
    pageTitle: <>All <em>Products</em></>,
    description: "Browse our available refurbished laptops and find the right fit.",
    pageDescription: "Browse our available refurbished laptops and find the right fit.",
    fallbackLabel: "Available now",
    skeletonCount: 8,
  },
  "best-sellers": {
    eyebrow: "PROVEN PICKS",
    title: "Top 5 Best Sellers",
    pageTitle: <>Top <em>Best Sellers</em></>,
    descriptionFallback: "Handpicked laptops our customers turn to most.",
    description: "Our highest-volume performers over the last 90 days.",
    pageDescriptionFallback: "Handpicked laptops our customers turn to most.",
    pageDescription: "Every laptop ranked by units sold over the last 90 days.",
    fallbackLabel: "Handpicked",
    metricLabel: "sold",
    skeletonCount: 5,
    pageSkeletonCount: 8,
    viewAll: "/best-sellers",
  },
  trending: {
    eyebrow: "POPULAR RIGHT NOW",
    title: <><Flame size={31} /> Trending</>,
    pageTitle: <><Flame size={28} /> Top <em>Trending</em></>,
    descriptionFallback: "Fresh in-stock picks while recent sales build.",
    description: "Laptops customers are buying most in the last 30 days.",
    pageDescriptionFallback: "Fresh in-stock picks while recent sales build.",
    pageDescription: "Laptops ordered most frequently in the last 30 days.",
    fallbackLabel: "Trending",
    metricLabel: "orders",
    skeletonCount: 5,
    pageSkeletonCount: 8,
    viewAll: "/trending",
  },
};

export default function ProductCollection({
  variant,
  products = [],
  fallback = false,
  status,
  error,
  onRetry,
  page = false,
  count,
  pageClassName = "",
  gridClassName = "",
  renderContent,
}) {
  const config = collectionConfig[variant];
  if (!config) throw new Error(`Unknown product collection variant: ${variant}`);

  const heading = page ? config.pageTitle || config.title : config.title;
  const description = page
    ? fallback ? config.pageDescriptionFallback : config.pageDescription
    : fallback ? config.descriptionFallback : config.description;
  const headingId = `${variant}-collection-title`;
  const content = status === "loading" ? (
    <div
      className={`best-sellers__grid ${gridClassName}`.trim()}
      aria-label={`Loading ${variant === "all-products" ? "products" : variant}`}
    >
      {Array.from({
        length: page ? config.pageSkeletonCount || config.skeletonCount : config.skeletonCount,
      }, (_, index) => (
        <div className="best-seller-skeleton" key={index} />
      ))}
    </div>
  ) : error ? (
    <div className={`state-card${page ? " state-card--error" : " state-card--inline"}`}>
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
  ) : renderContent ? (
    renderContent(products)
  ) : (
    <div className={`best-sellers__grid ${gridClassName}`.trim()}>
      {products.map((product) => (
        <BestSellerCard
          key={product.id}
          product={product}
          fallback={fallback}
          metricLabel={config.metricLabel}
          fallbackLabel={config.fallbackLabel}
        />
      ))}
    </div>
  );

  if (page) {
    return (
      <main className={`best-sellers-page ${pageClassName} layout-main`.trim()}>
        <Link className="best-sellers-page__back" to="/">
          <ArrowLeft size={16} /> Back to home
        </Link>
        <header className="best-sellers-page__heading">
          <p className="eyebrow typography-body"><span />{config.eyebrow}</p>
          <h1 className="typography-h1">{heading}</h1>
          <p className="typography-body">{description}</p>
          {count !== undefined && (
            <span>{count} {count === 1 ? "laptop" : "laptops"}</span>
          )}
        </header>
        {content}
      </main>
    );
  }

  return (
    <section
      className={`best-sellers${variant === "trending" ? " trending-section" : ""}`}
      aria-labelledby={headingId}
    >
      <div className="best-sellers__heading">
        <div>
          <p className="eyebrow typography-body"><span />{config.eyebrow}</p>
          <h2 id={headingId} className="typography-h2">{heading}</h2>
          <p className="typography-body">{description}</p>
        </div>
        {config.viewAll && (
          <Link className="best-sellers__view-all" to={config.viewAll}>
            View all <ArrowRight size={16} />
          </Link>
        )}
      </div>
      {content}
    </section>
  );
}
