import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Check, CircleAlert, PackageCheck, ShieldCheck } from "lucide-react";
import { Link, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useAppDispatch, useAppSelector } from "../../../app/hooks";
import { formatPrice, gradeLabels } from "../../../shared/format";
import { apiRequest } from "../../../shared/api/client";
import { cancelOrder, fetchOrder } from "../state/checkoutSlice";
import { startOnlinePayment } from "../service/payment";
import { getGuestOrderToken } from "../service/guestOrder";
import RefurbishedBadge from "../../../shared/components/RefurbishedBadge";

function prettyStatus(value = "") {
  return value.toLowerCase().replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export default function OrderPage() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const { order, orderStatus, orderError, cancelStatus, cancelError } = useAppSelector((state) => state.checkout);
  const user = useAppSelector((state) => state.auth.user);
  const guestAccessToken = getGuestOrderToken(id);
  const [paymentError, setPaymentError] = useState("");
  const [paymentStarting, setPaymentStarting] = useState(false);

  useEffect(() => {
    dispatch(fetchOrder(id));
  }, [dispatch, id, location.search]);

  useEffect(() => {
    if (searchParams.get("payment") !== "return") return undefined;
    let cancelled = false;
    let timer;
    async function reconcile() {
      for (let attempt = 0; attempt < 5 && !cancelled; attempt += 1) {
        try {
          const path = guestAccessToken
            ? `/orders/guest/${encodeURIComponent(id)}/payments/status`
            : `/orders/${encodeURIComponent(id)}/payments/status`;
          const result = await apiRequest(path, {
            method: "POST",
            body: {},
            ...(guestAccessToken ? { headers: { "x-guest-order-token": guestAccessToken } } : {}),
          });
          await dispatch(fetchOrder(id));
          if (["SUCCEEDED", "FAILED", "CANCELLED"].includes(result.payment?.status)) return;
        } catch (error) {
          if (!cancelled) setPaymentError(`${error.message} Refresh this order in a moment to check the latest status.`);
          return;
        }
        if (attempt < 4) {
          await new Promise((resolve) => { timer = window.setTimeout(resolve, 1800); });
        }
      }
    }
    void reconcile();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [dispatch, guestAccessToken, id, searchParams]);

  const isForThisOrder = order?.id === id;
  const pending = isForThisOrder && ["PENDING", "PAYMENT_PROCESSING"].includes(order.status) && ["PENDING", "FAILED", "CANCELLED", "PROCESSING"].includes(order.paymentStatus);
  const canCancel = pending && order.paymentStatus !== "PROCESSING";
  const canPayOnline = pending && order.payments?.some((payment) => payment.provider === "phonepe");
  const shippingAddress = order?.addresses?.find((address) => address.type === "SHIPPING");

  async function retryPayment() {
    if (!order) return;
    setPaymentError("");
    setPaymentStarting(true);
    try {
      await startOnlinePayment({ order, user, navigate, onError: setPaymentError });
    } catch (error) {
      setPaymentError(error.message);
    } finally {
      setPaymentStarting(false);
    }
  }

  async function handleCancel() {
    if (!order || !window.confirm("Cancel this order? Reserved stock will be released.")) return;
    const result = await dispatch(cancelOrder(order.id));
    if (cancelOrder.fulfilled.match(result)) dispatch(fetchOrder(id));
  }

  if (!isForThisOrder && orderStatus !== "failed") return <main className="commerce-page layout-main"><div className="state-card"><h3 className="typography-h3">Loading your order…</h3></div></main>;
  if (orderStatus === "failed") {
    return <main className="commerce-page layout-main"><div className="state-card state-card--error"><CircleAlert size={28} /><h3 className="typography-h3">We couldn’t load this order.</h3><p className="typography-body">{orderError || "Order information is not available."}</p><Link className="button button--outline" to="/account">Back to your account</Link></div></main>;
  }

  const successMessage = order.paymentStatus === "SUCCEEDED";
  return (
    <main className="commerce-page order-page layout-main">
      <div className="commerce-page__heading">
        <Link className="auth-back" to={guestAccessToken ? "/" : "/account"}><ArrowLeft size={15} /> {guestAccessToken ? "Back to shopping" : "Back to your account"}</Link>
        <p className="eyebrow typography-body">{successMessage ? "PAYMENT CONFIRMED" : "ORDER DETAILS"}</p>
        <h1 className="typography-h1">{successMessage ? "Thank you for your order." : order.status === "CANCELLED" ? "Order cancelled." : "Your order is in safe hands."}</h1>
        <p className="typography-body">Order <strong className="typography-strong">{order.orderNumber}</strong> · Placed {new Date(order.createdAt).toLocaleString()}</p>
      </div>

      {successMessage && <div className="notice notice--success" role="status"><Check size={17} /> Payment received. We’ll keep you updated as your order progresses.</div>}
      {searchParams.get("payment") === "return" && ["PENDING", "PROCESSING"].includes(order.paymentStatus) && <div className="notice" role="status">PhonePe returned you to your order. We’re confirming the payment status with PhonePe now.</div>}
      {(paymentError || cancelError || (searchParams.get("payment") === "verify-failed" && location.state?.paymentError)) && <div className="notice notice--error" role="alert">{paymentError || cancelError || location.state?.paymentError}</div>}

      <div className="order-layout">
        <section className="order-details-main">
          <article className="order-card card-padding">
            <div className="order-card__heading"><span><PackageCheck size={18} /></span><div><h2 className="typography-h2">Order status</h2><p className="typography-body">Current status for your order.</p></div></div>
            <div className="order-status-grid">
              <div><small className="typography-small">Order</small><strong className="typography-strong">{prettyStatus(order.status)}</strong></div>
              <div><small className="typography-small">Payment</small><strong className="typography-strong">{prettyStatus(order.paymentStatus)}</strong></div>
              {order.paymentExpiresAt && pending && <div><small className="typography-small">Payment deadline</small><strong className="typography-strong">{new Date(order.paymentExpiresAt).toLocaleString()}</strong></div>}
            </div>
            {canPayOnline && <div className="order-payment-actions">
              <p className="typography-body">Payment is not complete. Finish payment before the order’s payment window expires.</p>
              <button className="button button--primary typography-button" type="button" disabled={paymentStarting} onClick={retryPayment}>{paymentStarting ? "Opening secure payment…" : "Retry payment"} <ArrowRight size={15} /></button>
            </div>}
            {canCancel && <button className="order-cancel-button typography-button" type="button" disabled={cancelStatus === "loading"} onClick={handleCancel}>{cancelStatus === "loading" ? "Cancelling…" : "Cancel this order"}</button>}
          </article>

          <article className="order-card card-padding">
            <div className="order-card__heading"><span><PackageCheck size={18} /></span><div><h2 className="typography-h2">Items in your order</h2><p className="typography-body">{order.items.length} item(s)</p></div></div>
            <div className="order-items">
              {order.items.map((item) => (
                <div className="order-item" key={item.id}>
                  <div className="order-item__image">{item.laptop?.images?.[0]?.url && <img src={item.laptop.images[0].url} alt="" />}</div>
                  <div><RefurbishedBadge /><strong className="typography-strong">{item.productTitle}</strong><span>{gradeLabels[item.refurbishmentGrade] || item.refurbishmentGrade} condition · Qty {item.quantity}</span><small className="typography-small">SKU {item.productSku}</small></div>
                  <b>{formatPrice(Number(item.unitPrice) * item.quantity, order.currency)}</b>
                </div>
              ))}
            </div>
          </article>

          {shippingAddress && <article className="order-card card-padding">
            <div className="order-card__heading"><span><ShieldCheck size={18} /></span><div><h2 className="typography-h2">Delivery address</h2><p className="typography-body">Address saved with this order.</p></div></div>
            <address className="order-address"><strong className="typography-strong">{shippingAddress.firstName} {shippingAddress.lastName}</strong><br />{shippingAddress.addressLine1}{shippingAddress.addressLine2 ? `, ${shippingAddress.addressLine2}` : ""}<br />{shippingAddress.city}, {shippingAddress.state} {shippingAddress.postalCode}, {shippingAddress.countryCode}<br />{shippingAddress.phone}</address>
          </article>}
          {(order.companyName || order.gstin) && <article className="order-card card-padding"><div className="order-card__heading"><span><ShieldCheck size={18} /></span><div><h2 className="typography-h2">GST invoice details</h2><p className="typography-body">Provided for this order.</p></div></div><p className="typography-body">{order.companyName}{order.companyName && order.gstin ? " · " : ""}{order.gstin}</p></article>}
        </section>

        <aside className="order-summary order-detail-summary">
          <h2 className="typography-h2">Payment summary</h2>
          <div><span>Subtotal</span><strong className="typography-strong">{formatPrice(order.subtotal, order.currency)}</strong></div>
          {Number(order.discountAmount) > 0 && <div><span>Discount</span><strong className="discount-amount typography-strong">−{formatPrice(order.discountAmount, order.currency)}</strong></div>}
          <div><span>Shipping</span><strong className="typography-strong">{Number(order.shippingAmount) ? formatPrice(order.shippingAmount, order.currency) : "Free"}</strong></div>
          <div><span>Taxes</span><strong className="typography-strong">{Number(order.taxAmount) ? formatPrice(order.taxAmount, order.currency) : formatPrice(0, order.currency)}</strong></div>
          {(() => {
            const fee = Math.round((Number(order.totalAmount) - Number(order.subtotal) + Number(order.discountAmount) - Number(order.shippingAmount) - Number(order.taxAmount)) * 100) / 100;
            return fee > 0 ? <div><span>Credit Card convenience fee (1.99%)</span><strong className="typography-strong">{formatPrice(fee, order.currency)}</strong></div> : null;
          })()}
          <div className="order-summary__total"><span>Total</span><strong className="typography-strong">{formatPrice(order.totalAmount, order.currency)}</strong></div>
          <p className="typography-body">Payment status: {prettyStatus(order.paymentStatus)}</p>
          <Link className="button button--outline button--full" to="/">Continue shopping <ArrowRight size={15} /></Link>
        </aside>
      </div>
    </main>
  );
}
