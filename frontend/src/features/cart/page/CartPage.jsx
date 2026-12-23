import { useEffect } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Minus,
  PackageCheck,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  Truck,
} from "lucide-react";
import { Link } from "react-router-dom";
import { useAppDispatch, useAppSelector } from "../../../app/hooks";
import { fetchCart, removeCartItem, updateCartItem } from "../state/cartSlice";
import { formatPrice } from "../../../shared/format";
import RefurbishedBadge from "../../../shared/components/RefurbishedBadge";

export default function CartPage() {
  const dispatch = useAppDispatch();
  const { cart, cartStatus, cartError } = useAppSelector((state) => state.cart);
  const items = cart?.items || [];
  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);
  const mixedCurrency = cart?.hasMixedCurrencies;
  const currency = cart?.currency || items[0]?.laptop?.currency || "INR";
  const isUpdating = cartStatus === "loading";

  useEffect(() => {
    if (!cart) dispatch(fetchCart());
  }, [cart, dispatch]);

  return (
    <main className="cart-page">
      <div className="cart-page__container">
        <Link className="cart-page__back" to="/products">
          <ArrowLeft size={16} /> Continue shopping
        </Link>

        <header className="cart-page__heading">
          <div>
            <p className="eyebrow typography-body"><span />YOUR SHOPPING BAG</p>
            <h1 className="typography-h1">Review your laptops</h1>
            <p className="typography-body">
              Everything is quality-checked and ready for a new chapter.
            </p>
          </div>
          {items.length > 0 && (
            <span className="cart-page__count">
              {itemCount} {itemCount === 1 ? "item" : "items"}
            </span>
          )}
        </header>

        {cartError && (
          <div className="cart-page__alert" role="alert">{cartError}</div>
        )}

        {isUpdating && !cart ? (
          <div className="cart-page__loading" aria-live="polite">
            <span className="cart-page__loader" />
            <p className="typography-body">Loading your shopping bag...</p>
          </div>
        ) : items.length === 0 ? (
          <section className="cart-empty">
            <div className="cart-empty__icon"><ShoppingBag size={34} /></div>
            <p className="eyebrow typography-body">YOUR BAG IS EMPTY</p>
            <h2 className="typography-h2">A better laptop is waiting.</h2>
            <p className="typography-body">
              Explore quality-checked refurbished laptops with warranty coverage and expert support.
            </p>
            <Link className="button button--primary typography-button" to="/products">
              Explore laptops <ArrowRight size={17} />
            </Link>
          </section>
        ) : (
          <div className="cart-page__layout">
            <section className="cart-list" aria-label="Shopping bag items">
              <div className="cart-list__header">
                <h2 className="typography-h2">Your items</h2>
                <span>Price</span>
              </div>

              {items.map((item) => {
                const laptop = item.laptop;
                const image = laptop?.images?.[0];
                const imageUrl = typeof image === "string" ? image : image?.url;
                const stockQuantity = Number(laptop?.stockQuantity) || 1;

                return (
                  <article className="cart-line-card" key={item.id}>
                    <Link className="cart-line-card__media" to={`/laptops/${laptop?.id}`}>
                      {imageUrl ? (
                        <img
                          src={imageUrl}
                          alt={image?.altText || laptop?.title}
                          loading="lazy"
                        />
                      ) : (
                        <span className="cart-line-card__placeholder">No image</span>
                      )}
                    </Link>

                    <div className="cart-line-card__details">
                      <p className="cart-line-card__brand typography-body">{laptop?.brand}</p>
                      <h3 className="typography-h3">
                        <Link to={`/laptops/${laptop?.id}`}>{laptop?.title}</Link>
                      </h3>
                      <RefurbishedBadge grade={laptop?.refurbishmentGrade} />
                      <p className="cart-line-card__specs typography-body">
                        {[laptop?.processor, laptop?.ramGB && `${laptop.ramGB}GB RAM`,
                          laptop?.storageGB && `${laptop.storageGB}GB ${laptop.storageType || ""}`]
                          .filter(Boolean).join(" · ")}
                      </p>
                      <div className="cart-line-card__bottom">
                        <div className="cart-quantity" aria-label={`Quantity for ${laptop?.title}`}>
                          <button
                            type="button"
                            aria-label="Decrease quantity"
                            disabled={isUpdating || item.quantity <= 1}
                            onClick={() => dispatch(updateCartItem({
                              itemId: item.id,
                              quantity: item.quantity - 1,
                            }))}
                          >
                            <Minus size={15} />
                          </button>
                          <span aria-live="polite">{item.quantity}</span>
                          <button
                            type="button"
                            aria-label="Increase quantity"
                            disabled={isUpdating || item.quantity >= stockQuantity}
                            onClick={() => dispatch(updateCartItem({
                              itemId: item.id,
                              quantity: item.quantity + 1,
                            }))}
                          >
                            <Plus size={15} />
                          </button>
                        </div>
                        <button
                          className="cart-line-card__remove"
                          type="button"
                          disabled={isUpdating}
                          onClick={() => dispatch(removeCartItem(item.id))}
                        >
                          <Trash2 size={15} /> Remove
                        </button>
                      </div>
                    </div>

                    <div className="cart-line-card__price">
                      <strong>{formatPrice(laptop?.price, laptop?.currency)}</strong>
                      {item.quantity > 1 && (
                        <span>
                          {formatPrice(Number(laptop?.price) * item.quantity, laptop?.currency)} total
                        </span>
                      )}
                    </div>
                  </article>
                );
              })}
            </section>

            <aside className="cart-summary" aria-label="Order summary">
              <div className="cart-summary__heading">
                <p className="eyebrow typography-body">ORDER SUMMARY</p>
                <h2 className="typography-h2">Your total</h2>
              </div>
              <div className="cart-summary__row">
                <span>Subtotal ({itemCount} {itemCount === 1 ? "item" : "items"})</span>
                <strong>
                  {mixedCurrency ? "Mixed currencies" : formatPrice(cart?.subtotal, currency)}
                </strong>
              </div>
              <div className="cart-summary__row cart-summary__row--muted">
                <span>Shipping & taxes</span>
                <span>Calculated at checkout</span>
              </div>
              {mixedCurrency && (
                <p className="cart-summary__warning">
                  Your bag contains multiple currencies. Remove items so checkout can use one currency.
                </p>
              )}
              <Link
                className={`button button--primary button--full cart-summary__checkout${mixedCurrency ? " is-disabled" : ""}`}
                to={mixedCurrency ? "#" : "/checkout"}
                aria-disabled={mixedCurrency}
                onClick={(event) => {
                  if (mixedCurrency) event.preventDefault();
                }}
              >
                Proceed to checkout <ArrowRight size={17} />
              </Link>
              <Link className="cart-summary__continue" to="/products">
                Continue shopping
              </Link>

              <div className="cart-summary__trust">
                <p><ShieldCheck size={18} /> Secure checkout</p>
                <p><BadgeCheck size={18} /> Quality checked</p>
                <p><Truck size={18} /> Delivery updates</p>
              </div>
            </aside>
          </div>
        )}

        {items.length > 0 && (
          <div className="cart-page__assurances">
            <div><PackageCheck size={22} /><span><strong>Tested & cleaned</strong><small>Every laptop is inspected before dispatch.</small></span></div>
            <div><ShieldCheck size={22} /><span><strong>Warranty included</strong><small>Coverage for extra peace of mind.</small></span></div>
            <div><Truck size={22} /><span><strong>Tracked delivery</strong><small>Updates from dispatch to your door.</small></span></div>
          </div>
        )}
      </div>
    </main>
  );
}
