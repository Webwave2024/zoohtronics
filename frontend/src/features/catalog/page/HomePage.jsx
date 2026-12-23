import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  CircleHelp,
  Leaf,
  ShieldCheck,
} from "lucide-react";
import { Link } from "react-router-dom";
import { useAppDispatch, useAppSelector } from "../../../app/hooks";
import {
  fetchBestSellers,
  fetchProducts,
  fetchSpotlight,
  fetchTrending,
} from "../state/catalogSlice";
import ProductSection from "../components/ProductSection";
import Spotlight from "../components/Spotlight";

function Benefit({ icon: Icon, title, copy }) {
  return (
    <div className="benefit">
      <span className="benefit__icon"><Icon size={24} strokeWidth={1.8} /></span>
      <span><strong className="typography-strong">{title}</strong><small className="typography-small">{copy}</small></span>
    </div>
  );
}

export default function HomePage() {
  const dispatch = useAppDispatch();
  const {
    products,
    bestSellers,
    bestSellersFallback,
    bestSellersStatus,
    bestSellersError,
    trending,
    trendingFallback,
    trendingStatus,
    trendingError,
    spotlight,
    spotlightStatus,
    spotlightError,
    query,
    productsStatus,
    productsError,
  } = useAppSelector((state) => state.catalog);
  const [activeHeroSlide, setActiveHeroSlide] = useState(0);
  const heroSlides = [
    { src: "/heroimage2.jpeg", alt: "Gaming laptops with colorful lighting" },
    { src: "/heroimage3.jpeg", alt: "Laptops displayed in a modern workspace" },
    { src: "/heroimage4.jpeg", alt: "Laptops displayed in a bright office" },
    
  ]
    .filter((slide, index, slides) => slides.findIndex((item) => item.src === slide.src) === index)
    .slice(0, 5);
  const activeHeroSlideIndex = activeHeroSlide % heroSlides.length;
  const currentHeroSlide = heroSlides[activeHeroSlideIndex];

  useEffect(() => {
    if (heroSlides.length < 2 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return undefined;
    const timer = window.setInterval(() => {
      setActiveHeroSlide((current) => (current + 1) % heroSlides.length);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [heroSlides.length]);

  useEffect(() => {
    const controller = new AbortController();
    dispatch(fetchBestSellers(undefined, { signal: controller.signal }));
    return () => controller.abort();
  }, [dispatch]);

  useEffect(() => {
    const controller = new AbortController();
    dispatch(fetchTrending(undefined, { signal: controller.signal }));
    return () => controller.abort();
  }, [dispatch]);

  useEffect(() => {
    const controller = new AbortController();
    dispatch(fetchSpotlight(undefined, { signal: controller.signal }));
    return () => controller.abort();
  }, [dispatch]);

  useEffect(() => {
    const controller = new AbortController();
    dispatch(fetchProducts({ ...query, page: 1, pageSize: 5 }, { signal: controller.signal }));
    return () => controller.abort();
  }, [dispatch, query]);

  return (
    <main>
      <section className="hero">
        <img
          key={currentHeroSlide.src}
          className="hero__image"
          src={currentHeroSlide.src}
          alt=""
          aria-hidden="true"
        />
        <div className="hero__inner">
          <div className="hero-copy">
            <p className="eyebrow typography-body"><span />A BETTER WAY TO BUY TECH</p>
            <h1 className="typography-h1">Good tech.<br /><em>Less baggage.</em></h1>
            <p className="hero-copy__description typography-body">
              Shop quality-checked refurbished laptops that work hard, cost less, and deserve another life.
            </p>
            <div className="hero-copy__actions">
              <a className="button button--primary" href="#featured">Shop all laptops <ArrowRight size={17} /></a>
              <a className="text-link" href="#our-promise">Why refurbished <ArrowRight size={15} /></a>
            </div>
          </div>
        </div>
        {heroSlides.length > 1 && (
          <>
            <div className="hero__controls" role="group" aria-label="Hero image controls">
              <button
                className="hero__arrow typography-button"
                type="button"
                aria-label="Show previous image"
                onClick={() => setActiveHeroSlide((current) => (current % heroSlides.length - 1 + heroSlides.length) % heroSlides.length)}
              >
                <ArrowLeft size={20} />
              </button>
              <button
                className="hero__arrow typography-button"
                type="button"
                aria-label="Show next image"
                onClick={() => setActiveHeroSlide((current) => (current % heroSlides.length + 1) % heroSlides.length)}
              >
                <ArrowRight size={20} />
              </button>
            </div>
            <div className="hero__indicators" role="group" aria-label="Choose a hero image">
              {heroSlides.map((slide, index) => (
                <button
                  key={slide.src}
                  className={`hero__indicator${index === activeHeroSlideIndex ? " is-active" : ""}`}
                  type="button"
                  aria-label={`Show image ${index + 1} of ${heroSlides.length}`}
                  aria-current={index === activeHeroSlideIndex ? "true" : undefined}
                  onClick={() => setActiveHeroSlide(index)}
                />
              ))}
            </div>
          </>
        )}
      </section>

      <section className="benefits" id="why-zohntronics" aria-label="Our shopping promise">
        <Benefit icon={BadgeCheck} title="Checked, not guessed" copy="Every laptop gets a quality check" />
        <Benefit icon={ShieldCheck} title="Warranty included" copy="Extra peace of mind in the box" />
        <Benefit icon={Leaf} title="A lighter footprint" copy="Give great technology another life" />
        <Benefit icon={CircleHelp} title="Here to help" copy="Real support when you need it" />
      </section>

      <ProductSection
        title="Top 5 Best Sellers"
        subtitle={
          bestSellersFallback
            ? "Handpicked laptops our customers turn to most."
            : "Our highest-volume performers over the last 90 days."
        }
        type="best-sellers"
        products={bestSellers}
        limit={5}
        viewAllLink="/best-sellers"
        loading={bestSellersStatus === "loading"}
        error={bestSellersError}
        onRetry={() => dispatch(fetchBestSellers())}
        cardFallback={bestSellersFallback}
        fallbackLabel="Handpicked"
      />
      <ProductSection
        title="Trending Products"
        subtitle={
          trendingFallback
            ? "Fresh in-stock picks while recent sales build."
            : "Laptops customers are buying most in the last 30 days."
        }
        type="trending"
        products={trending}
        limit={5}
        viewAllLink="/trending"
        loading={trendingStatus === "loading"}
        error={trendingError}
        onRetry={() => dispatch(fetchTrending())}
        cardFallback={trendingFallback}
        metricLabel="orders"
        fallbackLabel="Trending"
      />

      <Spotlight
        product={spotlight}
        status={spotlightStatus}
        error={spotlightError}
        onRetry={() => dispatch(fetchSpotlight())}
      />

      <ProductSection
        id="featured"
        title="All Products"
        subtitle="Browse a few of our available refurbished laptops."
        type="all-products"
        products={products}
        limit={5}
        viewAllLink="/products"
        loading={productsStatus === "loading"}
        error={productsError}
        onRetry={() => dispatch(fetchProducts({ ...query, page: 1, pageSize: 5 }))}
        emptyMessage="New refurbished laptops will appear here when they are in stock."
        gridClassName="all-products-grid"
        cardFallback
        fallbackLabel={(product) =>
          product.featured ? "Featured pick" : "Available now"
        }
      />

      <section className="promise" id="our-promise">
        <div className="promise__mark"><ShieldCheck size={29} strokeWidth={1.5} /></div>
        <div>
          <p className="eyebrow typography-body">A LITTLE MORE CERTAINTY</p>
          <h2 className="typography-h2">Pre-loved. <em>Professionally prepared.</em></h2>
          <p className="typography-body">Every listing shows you the details that matter, from condition and specs to warranty coverage—so you know exactly what’s coming home.</p>
        </div>
        <Link className="text-link" to="/products">Explore the collection <ArrowRight size={16} /></Link>
      </section>

      <section className="product-faq home-faq" aria-labelledby="home-faq-title">
        <div className="product-faq__heading">
          <p className="eyebrow typography-body">NEED TO KNOW?</p>
          <h2 id="home-faq-title" className="typography-h2">Frequently asked <em>questions</em></h2>
        </div>
        <div className="product-faq__list">
          <details>
            <summary>What does refurbished mean?</summary>
            <p className="typography-body">Our refurbished laptops are checked and graded. Each listing includes the condition notes and specifications for that device.</p>
          </details>
          <details>
            <summary>What warranty comes with a laptop?</summary>
            <p className="typography-body">Warranty coverage is included. Check each laptop’s listing for its specific warranty period.</p>
          </details>
          <details>
            <summary>Do laptop prices include GST?</summary>
            <p className="typography-body">Yes. Displayed laptop prices include 18% GST. Shipping options are shown at checkout.</p>
          </details>
          <details>
            <summary>How can I compare laptop specifications?</summary>
            <p className="typography-body">Open any laptop listing to review its processor generation, memory, storage, display, condition, and other specifications.</p>
          </details>
        </div>
      </section>
    </main>
  );
}
