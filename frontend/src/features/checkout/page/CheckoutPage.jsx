import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, CreditCard, MapPin, Plus, ShieldCheck } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { useAppDispatch, useAppSelector } from "../../../app/hooks";
import { apiRequest } from "../../../shared/api/client";
import { formatPrice } from "../../../shared/format";
import RefurbishedBadge from "../../../shared/components/RefurbishedBadge";
import { clearRemoteCart, fetchCart } from "../../cart/state/cartSlice";
import { createAddress, fetchAddresses, placeOrder } from "../state/checkoutSlice";
import checkoutService from "../service/checkoutService";
import { createCheckoutKey, saveGuestOrderToken } from "../service/guestOrder";
import { startOnlinePayment } from "../service/payment";

const emptyAddress = {
  firstName: "", lastName: "", phone: "", addressLine1: "", addressLine2: "",
  city: "", state: "", postalCode: "", countryCode: "IN", isDefault: false,
};
const gstinPattern = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

export default function CheckoutPage() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const { cart, cartStatus, cartError } = useAppSelector((state) => state.cart);
  const { addresses, addressesStatus, addressesError, saveAddressStatus, saveAddressError, placeOrderStatus, placeOrderError } = useAppSelector((state) => state.checkout);
  const { status: authStatus, user } = useAppSelector((state) => state.auth);
  const authenticated = authStatus === "authenticated";
  const [selectedAddress, setSelectedAddress] = useState("");
  const [showAddressForm, setShowAddressForm] = useState(false);
  const [addressForm, setAddressForm] = useState(emptyAddress);
  const [guestContact, setGuestContact] = useState({
    email: "", firstName: "", lastName: "", phone: "", addressLine1: "", addressLine2: "",
    city: "", state: "", postalCode: "",
  });
  const [requestGstInvoice, setRequestGstInvoice] = useState(false);
  const [companyName, setCompanyName] = useState("");
  const [gstin, setGstin] = useState("");
  const [couponCode, setCouponCode] = useState("");
  const [coupon, setCoupon] = useState(null);
  const [couponError, setCouponError] = useState("");
  const [couponLoading, setCouponLoading] = useState(false);
  const [checkoutError, setCheckoutError] = useState("");
  const [guestSubmitting, setGuestSubmitting] = useState(false);
  const [paymentStarting, setPaymentStarting] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState("UPI");
  const guestCheckoutAttempt = useRef({ payload: "", key: "" });

  const items = cart?.items || [];
  const activeAddress = selectedAddress || (addresses.find((address) => address.isDefault) || addresses[0])?.id || "";

  useEffect(() => {
    if (authenticated) dispatch(fetchAddresses());
  }, [authenticated, dispatch]);

  useEffect(() => {
    if (!cart) dispatch(fetchCart());
  }, [cart, dispatch]);

  async function submitAddress(event) {
    event.preventDefault();
    const result = await dispatch(createAddress(addressForm));
    if (createAddress.fulfilled.match(result)) {
      setSelectedAddress(result.payload.created.id);
      setAddressForm(emptyAddress);
      setShowAddressForm(false);
    }
  }

  async function applyCoupon(event) {
    event.preventDefault();
    setCouponLoading(true);
    setCouponError("");
    setCoupon(null);
    try {
      const result = await apiRequest("/orders/coupons/validate", { method: "POST", body: { code: couponCode.trim() } });
      setCoupon(result.coupon);
    } catch (error) {
      setCouponError(error.message);
    } finally {
      setCouponLoading(false);
    }
  }

  async function completeCheckout(event) {
    event.preventDefault();
    setCheckoutError("");
    let order;

    if (authenticated) {
      const result = await dispatch(placeOrder({
        shippingAddressId: activeAddress,
        paymentMethod,
        ...(coupon ? { couponCode: coupon.code } : {}),
        ...(requestGstInvoice ? { companyName: companyName.trim(), gstin: gstin.trim().toUpperCase() } : {}),
      }));
      if (!placeOrder.fulfilled.match(result)) return;
      order = result.payload;
    } else {
      setGuestSubmitting(true);
      try {
        const guestPayload = {
          email: guestContact.email.trim(),
          shippingAddress: {
            firstName: guestContact.firstName.trim(),
            lastName: guestContact.lastName.trim(),
            phone: guestContact.phone.trim(),
            addressLine1: guestContact.addressLine1.trim(),
            ...(guestContact.addressLine2.trim() ? { addressLine2: guestContact.addressLine2.trim() } : {}),
            city: guestContact.city.trim(),
            state: guestContact.state.trim(),
            postalCode: guestContact.postalCode.trim(),
            countryCode: "IN",
          },
          items: items.map((item) => ({ laptopId: item.laptopId || item.laptop.id, quantity: item.quantity })),
          paymentMethod,
          ...(requestGstInvoice ? { companyName: companyName.trim(), gstin: gstin.trim().toUpperCase() } : {}),
        };
        const serializedPayload = JSON.stringify(guestPayload);
        if (guestCheckoutAttempt.current.payload !== serializedPayload) {
          guestCheckoutAttempt.current = { payload: serializedPayload, key: createCheckoutKey() };
        }
        const result = await checkoutService.placeGuestOrder(guestPayload, guestCheckoutAttempt.current.key);
        order = result.order;
        guestCheckoutAttempt.current = { payload: "", key: "" };
        saveGuestOrderToken(order.id, result.guestAccessToken);
        await dispatch(clearRemoteCart());
      } catch (error) {
        setCheckoutError(error.message || "We couldn't create your order. Please review your details and try again.");
        setGuestSubmitting(false);
        return;
      }
      setGuestSubmitting(false);
    }

    if (order.paymentStatus === "SUCCEEDED") {
      navigate(`/orders/${order.id}?placed=1`, { replace: true });
      return;
    }
    setPaymentStarting(true);
    try {
      await startOnlinePayment({ order, user });
    } catch (error) {
      setCheckoutError(`${error.message} Order ${order.orderNumber} has been created; open its details to retry or cancel.`);
      navigate(`/orders/${order.id}?payment=setup-failed`, { state: { paymentError: error.message } });
    } finally {
      setPaymentStarting(false);
    }
  }

  const subtotal = Number(cart?.subtotal || 0);
  const discount = Number(coupon?.discountAmount || 0);
  const deliveryCharges = 0;
  const gstCharges = 0;
  const basePayable = Math.max(0, (coupon ? Number(coupon.totalAmount) : subtotal) + deliveryCharges + gstCharges);
  const convenienceFee = paymentMethod === "CARD" ? Math.round(basePayable * 0.0199 * 100) / 100 : 0;
  const total = Math.round((basePayable + convenienceFee) * 100) / 100;
  const currency = cart?.currency || items[0]?.laptop?.currency || "INR";
  const guestDetailsComplete = [guestContact.email, guestContact.firstName, guestContact.lastName, guestContact.phone, guestContact.addressLine1, guestContact.city, guestContact.state, guestContact.postalCode].every((value) => value.trim());
  const gstDetailsValid = !requestGstInvoice || (companyName.trim() && gstinPattern.test(gstin.trim().toUpperCase()));
  const disabled = !items.length || cart?.hasMixedCurrencies || cartStatus === "loading"
    || (authenticated ? !activeAddress : !guestDetailsComplete)
    || placeOrderStatus === "loading" || guestSubmitting || paymentStarting || !gstDetailsValid;

  if (cartStatus !== "loading" && cart && !items.length) {
    return <main className="commerce-page layout-main"><div className="state-card cart-page-empty"><h1 className="typography-h1">Your cart is empty.</h1><p className="typography-body">Add a laptop before starting checkout.</p><Link className="button button--primary" to="/">Browse laptops</Link></div></main>;
  }

  return (
    <main className="commerce-page checkout-page layout-main">
      <div className="commerce-page__heading">
        <Link className="auth-back" to="/cart"><ArrowLeft size={15} /> Back to your cart</Link>
        <p className="eyebrow typography-body">SAFE & SECURE CHECKOUT</p>
        <h1 className="typography-h1">Almost yours.</h1>
        <p className="typography-body">Confirm your delivery details and pay securely online.</p>
      </div>
      {(cartError || addressesError || placeOrderError || checkoutError) && <div className="notice notice--error" role="alert">{cartError || addressesError || placeOrderError || checkoutError}</div>}
      {cart?.hasMixedCurrencies && <div className="notice notice--error">Your cart has multiple currencies. Return to your cart and remove items until they use one currency.</div>}

      <div className="checkout-layout">
        <div className="checkout-main">
          <section className="checkout-card">
            <div className="checkout-card__heading"><span className="step-number">1</span><div><h2 className="typography-h2">Delivery details</h2><p className="typography-body">{authenticated ? "Choose where we should send your order." : "Enter your details. You can checkout without creating an account."}</p></div></div>
            {authenticated ? (
              <>
                {addressesStatus === "loading" && !addresses.length && <p className="form-hint typography-body">Loading saved addresses...</p>}
                {addresses.map((address) => (
                  <label className={`address-choice${activeAddress === address.id ? " is-selected" : ""}`} key={address.id}>
                    <input type="radio" name="address" value={address.id} checked={activeAddress === address.id} onChange={() => setSelectedAddress(address.id)}  className="typography-field"/>
                    <span className="address-choice__radio" />
                    <span className="address-choice__copy">
                      <strong className="typography-strong">{address.firstName} {address.lastName} {address.isDefault && <i>DEFAULT</i>}</strong>
                      <span>{address.addressLine1}{address.addressLine2 ? `, ${address.addressLine2}` : ""}</span>
                      <span>{address.city}, {address.state} {address.postalCode}, {address.countryCode}</span>
                      <span>{address.phone}</span>
                    </span>
                    <MapPin size={17} />
                  </label>
                ))}
                {!addresses.length && addressesStatus === "succeeded" && !showAddressForm && <p className="form-hint typography-body">Add a delivery address to continue.</p>}
                {!showAddressForm && <button className="add-address-toggle typography-button" type="button" onClick={() => setShowAddressForm(true)}><Plus size={16} /> Add a new address</button>}
                {showAddressForm && (
                  <form className="address-form-card" onSubmit={submitAddress}>
                    <div className="address-form-card__heading"><h3 className="typography-h3">New delivery address</h3><button type="button" onClick={() => setShowAddressForm(false)} className="typography-button">Cancel</button></div>
                    <div className="form-row">
                      <label className="typography-label"><span>First name</span><input required maxLength={100} value={addressForm.firstName} onChange={(event) => setAddressForm((current) => ({ ...current, firstName: event.target.value }))}  className="typography-field"/></label>
                      <label className="typography-label"><span>Last name</span><input required maxLength={100} value={addressForm.lastName} onChange={(event) => setAddressForm((current) => ({ ...current, lastName: event.target.value }))}  className="typography-field"/></label>
                    </div>
                    <label className="typography-label"><span>Phone</span><input required type="tel" maxLength={30} value={addressForm.phone} onChange={(event) => setAddressForm((current) => ({ ...current, phone: event.target.value }))}  className="typography-field"/></label>
                    <label className="typography-label"><span>Address line 1</span><input required maxLength={250} value={addressForm.addressLine1} onChange={(event) => setAddressForm((current) => ({ ...current, addressLine1: event.target.value }))}  className="typography-field"/></label>
                    <label className="typography-label"><span>Address line 2 <small className="typography-small">(optional)</small></span><input maxLength={250} value={addressForm.addressLine2} onChange={(event) => setAddressForm((current) => ({ ...current, addressLine2: event.target.value }))}  className="typography-field"/></label>
                    <div className="form-row form-row--three">
                      <label className="typography-label"><span>City</span><input required maxLength={100} value={addressForm.city} onChange={(event) => setAddressForm((current) => ({ ...current, city: event.target.value }))}  className="typography-field"/></label>
                      <label className="typography-label"><span>State</span><input required maxLength={100} value={addressForm.state} onChange={(event) => setAddressForm((current) => ({ ...current, state: event.target.value }))}  className="typography-field"/></label>
                      <label className="typography-label"><span>Postal code</span><input required maxLength={20} value={addressForm.postalCode} onChange={(event) => setAddressForm((current) => ({ ...current, postalCode: event.target.value }))}  className="typography-field"/></label>
                    </div>
                    <label className="typography-label"><span>Country code</span><input required minLength={2} maxLength={2} value={addressForm.countryCode} onChange={(event) => setAddressForm((current) => ({ ...current, countryCode: event.target.value.toUpperCase() }))}  className="typography-field"/></label>
                    {saveAddressError && <p className="form-error typography-body">{saveAddressError}</p>}
                    <button className="button button--outline typography-button" type="submit" disabled={saveAddressStatus === "loading"}>{saveAddressStatus === "loading" ? "Saving..." : "Save address"}</button>
                  </form>
                )}
              </>
            ) : (
              <>
                <div className="guest-checkout-note"><ShieldCheck size={18} /><p className="typography-body"><strong className="typography-strong">No account needed.</strong> Add your delivery and contact details to continue as a guest.</p></div>
                <label className="typography-label"><span>Email address</span><input type="email" autoComplete="email" required maxLength={254} value={guestContact.email} onChange={(event) => setGuestContact((current) => ({ ...current, email: event.target.value }))}  className="typography-field"/></label>
                <div className="form-row">
                  <label className="typography-label"><span>First name</span><input autoComplete="given-name" required maxLength={100} value={guestContact.firstName} onChange={(event) => setGuestContact((current) => ({ ...current, firstName: event.target.value }))}  className="typography-field"/></label>
                  <label className="typography-label"><span>Last name</span><input autoComplete="family-name" required maxLength={100} value={guestContact.lastName} onChange={(event) => setGuestContact((current) => ({ ...current, lastName: event.target.value }))}  className="typography-field"/></label>
                </div>
                <label className="typography-label"><span>Phone number</span><input type="tel" autoComplete="tel" required maxLength={30} value={guestContact.phone} onChange={(event) => setGuestContact((current) => ({ ...current, phone: event.target.value }))}  className="typography-field"/></label>
                <label className="typography-label"><span>Address line 1</span><input autoComplete="address-line1" required maxLength={250} value={guestContact.addressLine1} onChange={(event) => setGuestContact((current) => ({ ...current, addressLine1: event.target.value }))}  className="typography-field"/></label>
                <label className="typography-label"><span>Address line 2 <small className="typography-small">(optional)</small></span><input autoComplete="address-line2" maxLength={250} value={guestContact.addressLine2} onChange={(event) => setGuestContact((current) => ({ ...current, addressLine2: event.target.value }))}  className="typography-field"/></label>
                <div className="form-row form-row--three">
                  <label className="typography-label"><span>City</span><input autoComplete="address-level2" required maxLength={100} value={guestContact.city} onChange={(event) => setGuestContact((current) => ({ ...current, city: event.target.value }))}  className="typography-field"/></label>
                  <label className="typography-label"><span>State</span><input autoComplete="address-level1" required maxLength={100} value={guestContact.state} onChange={(event) => setGuestContact((current) => ({ ...current, state: event.target.value }))}  className="typography-field"/></label>
                  <label className="typography-label"><span>PIN code</span><input autoComplete="postal-code" required maxLength={20} value={guestContact.postalCode} onChange={(event) => setGuestContact((current) => ({ ...current, postalCode: event.target.value }))}  className="typography-field"/></label>
                </div>
                <p className="form-hint typography-body">Already have an account? <Link to="/login" state={{ from: { pathname: "/checkout" } }}>Sign in</Link></p>
              </>
            )}
            <div className="gst-invoice-request">
              <label className="checkbox-line typography-label"><input type="checkbox" checked={requestGstInvoice} onChange={(event) => setRequestGstInvoice(event.target.checked)}  className="typography-field"/><span>Request a GST invoice <small className="typography-small">(optional)</small></span></label>
              {requestGstInvoice && <>
                <label className="typography-label"><span>Company name</span><input required maxLength={200} value={companyName} onChange={(event) => setCompanyName(event.target.value)}  className="typography-field"/></label>
                <label className="typography-label"><span>GSTIN</span><input required maxLength={15} autoCapitalize="characters" placeholder="15-character GSTIN" value={gstin} onChange={(event) => setGstin(event.target.value.toUpperCase())}  className="typography-field"/><small className="typography-small">These details will be saved with the order.</small></label>
              </>}
            </div>
          </section>

          <section className="checkout-card">
            <div className="checkout-card__heading"><span className="step-number">2</span><div><h2 className="typography-h2">Payment method</h2><p className="typography-body">Online payments are securely processed by PhonePe.</p></div></div>
            <div className="payment-options">
              <label className={`${paymentMethod === "UPI" ? "is-selected " : ""}typography-label`}>
                <input
                  type="radio"
                  name="paymentMethod"
                  value="UPI"
                  checked={paymentMethod === "UPI"}
                  onChange={() => setPaymentMethod("UPI")}
                  className="typography-field"
                />
                <ShieldCheck size={19} />
                <span>
                  <strong className="typography-strong">UPI / Net Banking / Wallet (PhonePe)</strong>
                  <small className="typography-small">No additional convenience fee</small>
                </span>
                <i />
              </label>
              <label className={`${paymentMethod === "CARD" ? "is-selected " : ""}typography-label`}>
                <input
                  type="radio"
                  name="paymentMethod"
                  value="CARD"
                  checked={paymentMethod === "CARD"}
                  onChange={() => setPaymentMethod("CARD")}
                  className="typography-field"
                />
                <CreditCard size={19} />
                <span>
                  <strong className="typography-strong">Credit Card (PhonePe)</strong>
                  <small className="typography-small">1.99% convenience fee applies and is included below</small>
                </span>
                <i />
              </label>
            </div>
            <p className="payment-security typography-body"><ShieldCheck size={15} /> Your payment details are handled securely by the payment provider.</p>
          </section>

          <section className="checkout-card checkout-products">
            <div className="checkout-card__heading"><span className="step-number">3</span><div><h2 className="typography-h2">Your items</h2><p className="typography-body">{items.reduce((sum, item) => sum + item.quantity, 0)} item(s) reserved at checkout.</p></div></div>
            {items.map((item) => (
              <div className="checkout-product" key={item.id}>
                <div className="checkout-product__image">{item.laptop.images?.[0]?.url && <img src={item.laptop.images[0].url} alt="" />}</div>
                <div><RefurbishedBadge /><strong className="typography-strong">{item.laptop.title}</strong><span>Grade: {item.laptop.refurbishmentGrade} · Qty {item.quantity}</span></div>
                <b>{formatPrice(Number(item.laptop.price) * item.quantity, item.laptop.currency)}</b>
              </div>
            ))}
          </section>
        </div>

        <aside className="order-summary checkout-summary">
          <h2 className="typography-h2">Order summary</h2>
          {authenticated && <form className="coupon-form" onSubmit={applyCoupon}>
            <label htmlFor="coupon-code" className="typography-label">Have a discount code?</label>
            <div><input id="coupon-code" value={couponCode} maxLength={40} onChange={(event) => { setCouponCode(event.target.value); setCoupon(null); setCouponError(""); }} placeholder="Enter code"  className="typography-field"/><button type="submit" disabled={!couponCode.trim() || couponLoading} className="typography-button">{couponLoading ? "Checking..." : "Apply"}</button></div>
            {couponError && <span className="form-error">{couponError}</span>}
            {coupon && <span className="coupon-success"><Check size={14} /> {coupon.code} applied</span>}
          </form>}
          <div><span>Product price</span><strong className="typography-strong">{formatPrice(subtotal, currency)}</strong></div>
          {coupon && <div><span>Discount</span><strong className="discount-amount typography-strong">−{formatPrice(discount, currency)}</strong></div>}
          <div><span>Delivery charges</span><strong className="typography-strong">{formatPrice(deliveryCharges, currency)}</strong></div>
          <div><span>GST</span><strong className="typography-strong">{formatPrice(gstCharges, currency)}</strong></div>
          <div>
            <span>{paymentMethod === "CARD" ? "Credit Card convenience fee (1.99%)" : "Payment convenience fee"}</span>
            <strong className="typography-strong">{formatPrice(convenienceFee, currency)}</strong>
          </div>
          <p className="typography-body">
            {paymentMethod === "CARD"
              ? "A 1.99% credit card convenience fee is included in the total payable amount before you confirm payment."
              : "No convenience fee is applied for UPI, net banking, or wallet payments."}
          </p>
          <div className="order-summary__total"><span>Total payable</span><strong className="typography-strong">{formatPrice(total, currency)}</strong></div>
          {placeOrderError && <div className="notice notice--error">{placeOrderError}</div>}
          {checkoutError && <div className="notice notice--error">{checkoutError}</div>}
          <button className="button button--primary button--full checkout-submit typography-button" type="button" onClick={completeCheckout} disabled={disabled}>
            {placeOrderStatus === "loading" || guestSubmitting || paymentStarting ? "Preparing secure checkout..." : "Pay Now with PhonePe"}<ArrowRight size={16} />
          </button>
          <div className="summary-assurance"><ShieldCheck size={15} /> Secure checkout <span>·</span> Warranty included</div>
          <Link className="checkout-back-link" to="/cart"><ArrowLeft size={14} /> Return to bag</Link>
        </aside>
      </div>
    </main>
  );
}
