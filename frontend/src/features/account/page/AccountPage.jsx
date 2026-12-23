import { useEffect, useState } from "react";
import {
  Archive,
  ArrowRight,
  CheckCircle2,
  Headset,
  Laptop,
  LayoutGrid,
  Lock,
  LogOut,
  MapPin,
  Phone,
  Plus,
  Shield,
  Trash2,
  UserRound,
} from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { useAppDispatch, useAppSelector } from "../../../app/hooks";
import { signOut, updateAuthenticatedUser } from "../../auth/state/authSlice";
import { fetchAddresses, fetchOrders } from "../../checkout/state/checkoutSlice";
import accountService from "../service/accountService";

const blankAddress = {
  label: "",
  firstName: "",
  lastName: "",
  phone: "",
  addressLine1: "",
  addressLine2: "",
  city: "",
  state: "",
  postalCode: "",
  countryCode: "IN",
  isDefault: false,
};

const inputBaseClass =
  "w-full rounded-lg border border-[#d9dde3] bg-white/80 px-3.5 py-2.5 text-sm text-[#202124] placeholder:text-[#8b9099] transition focus:border-[#970d16] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#970d16]/15";

const labelTextClass = "block text-xs font-semibold text-[#2a2d33] mb-1.5";

function getInitials(user) {
  const first = user?.firstName?.trim()?.[0] || "";
  const last = user?.lastName?.trim()?.[0] || "";
  if (first || last) return `${first}${last}`.toUpperCase();
  return (user?.email?.trim()?.[0] || "U").toUpperCase();
}

function AddressFields({ address, setAddress }) {
  function update(event) {
    const { name, value, checked, type } = event.target;
    setAddress((current) => ({
      ...current,
      [name]:
        type === "checkbox"
          ? checked
          : name === "countryCode"
            ? value.toUpperCase()
            : value,
    }));
  }

  return (
    <div className="space-y-3.5">
      <div>
        <label className={labelTextClass} htmlFor="addr-label">
          Label <span className="font-normal text-[#73777d]">(optional)</span>
        </label>
        <input
          id="addr-label"
          name="label"
          maxLength={100}
          placeholder="e.g. Primary Office, Home"
          value={address.label || ""}
          onChange={update}
          className={inputBaseClass}
        />
      </div>
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
        <div>
          <label className={labelTextClass} htmlFor="addr-first">First name</label>
          <input
            id="addr-first"
            required
            name="firstName"
            maxLength={100}
            autoComplete="given-name"
            value={address.firstName}
            onChange={update}
            className={inputBaseClass}
          />
        </div>
        <div>
          <label className={labelTextClass} htmlFor="addr-last">Last name</label>
          <input
            id="addr-last"
            required
            name="lastName"
            maxLength={100}
            autoComplete="family-name"
            value={address.lastName}
            onChange={update}
            className={inputBaseClass}
          />
        </div>
      </div>
      <div>
        <label className={labelTextClass} htmlFor="addr-phone">Phone</label>
        <input
          id="addr-phone"
          required
          name="phone"
          type="tel"
          maxLength={30}
          autoComplete="tel"
          value={address.phone}
          onChange={update}
          className={inputBaseClass}
        />
      </div>
      <div>
        <label className={labelTextClass} htmlFor="addr-line1">Address line 1</label>
        <input
          id="addr-line1"
          required
          name="addressLine1"
          maxLength={250}
          autoComplete="address-line1"
          value={address.addressLine1}
          onChange={update}
          className={inputBaseClass}
        />
      </div>
      <div>
        <label className={labelTextClass} htmlFor="addr-line2">
          Address line 2 <span className="font-normal text-[#73777d]">(optional)</span>
        </label>
        <input
          id="addr-line2"
          name="addressLine2"
          maxLength={250}
          autoComplete="address-line2"
          value={address.addressLine2 || ""}
          onChange={update}
          className={inputBaseClass}
        />
      </div>
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
        <div>
          <label className={labelTextClass} htmlFor="addr-city">City</label>
          <input
            id="addr-city"
            required
            name="city"
            maxLength={100}
            autoComplete="address-level2"
            value={address.city}
            onChange={update}
            className={inputBaseClass}
          />
        </div>
        <div>
          <label className={labelTextClass} htmlFor="addr-state">State</label>
          <input
            id="addr-state"
            required
            name="state"
            maxLength={100}
            autoComplete="address-level1"
            value={address.state}
            onChange={update}
            className={inputBaseClass}
          />
        </div>
        <div>
          <label className={labelTextClass} htmlFor="addr-postal">Postal code</label>
          <input
            id="addr-postal"
            required
            name="postalCode"
            maxLength={20}
            autoComplete="postal-code"
            value={address.postalCode}
            onChange={update}
            className={inputBaseClass}
          />
        </div>
      </div>
      <div>
        <label className={labelTextClass} htmlFor="addr-country">Country code</label>
        <input
          id="addr-country"
          required
          name="countryCode"
          minLength={2}
          maxLength={2}
          value={address.countryCode}
          onChange={update}
          className={`${inputBaseClass} uppercase`}
        />
      </div>
      <label className="flex cursor-pointer items-center gap-2.5 pt-1 text-xs font-medium text-[#3b3f46]">
        <input
          type="checkbox"
          name="isDefault"
          checked={address.isDefault}
          onChange={update}
          className="h-4 w-4 rounded border-[#cfd4dc] text-[#970d16] focus:ring-[#970d16]/30"
        />
        Set as default delivery address
      </label>
    </div>
  );
}

function CardHeader({ icon: Icon, title, subtitle }) {
  return (
    <div className="mb-6 flex items-center gap-3.5">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#efdadd] text-[#970d16]">
        <Icon size={18} strokeWidth={1.9} />
      </span>
      <div className="min-w-0">
        <h2 className="text-lg font-bold leading-snug text-[#1c1e22]">{title}</h2>
        <p className="text-xs text-[#6a6f78]">{subtitle}</p>
      </div>
    </div>
  );
}

export default function AccountPage() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const user = useAppSelector((state) => state.auth.user);
  const cart = useAppSelector((state) => state.cart.cart);
  const { addresses, addressesStatus, addressesError, orders, ordersStatus, ordersError } =
    useAppSelector((state) => state.checkout);

  const [activeTab, setActiveTab] = useState("overview");
  const [profile, setProfile] = useState({
    firstName: user?.firstName || "",
    lastName: user?.lastName || "",
    phone: user?.phone || "",
  });
  const [address, setAddress] = useState(blankAddress);
  const [editingAddressId, setEditingAddressId] = useState(null);
  const [profileStatus, setProfileStatus] = useState("idle");
  const [profileError, setProfileError] = useState("");
  const [addressError, setAddressError] = useState("");
  const [addressStatus, setAddressStatus] = useState("idle");
  const [showAddressForm, setShowAddressForm] = useState(false);
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [passwordStatus, setPasswordStatus] = useState("idle");
  const [passwordError, setPasswordError] = useState("");

  useEffect(() => {
    dispatch(fetchAddresses());
    dispatch(fetchOrders());
  }, [dispatch]);

  const cartItemCount = (cart?.items || []).reduce(
    (sum, item) => sum + (Number(item.quantity) || 1),
    0
  );

  const fullName =
    [user?.firstName, user?.lastName].filter(Boolean).join(" ") || "Account User";

  async function saveProfile(event) {
    event.preventDefault();
    setProfileStatus("loading");
    setProfileError("");
    try {
      const result = await accountService.updateProfile(profile);
      dispatch(updateAuthenticatedUser(result.user));
      setProfileStatus("succeeded");
    } catch (error) {
      setProfileError(error.message);
      setProfileStatus("failed");
    }
  }

  function startNewAddress() {
    setEditingAddressId(null);
    setAddress(blankAddress);
    setAddressError("");
    setShowAddressForm(true);
  }

  function startEditAddress(saved) {
    setEditingAddressId(saved.id);
    setAddress({
      label: saved.label || "",
      firstName: saved.firstName || "",
      lastName: saved.lastName || "",
      phone: saved.phone || "",
      addressLine1: saved.addressLine1 || "",
      addressLine2: saved.addressLine2 || "",
      city: saved.city || "",
      state: saved.state || "",
      postalCode: saved.postalCode || "",
      countryCode: saved.countryCode || "IN",
      isDefault: Boolean(saved.isDefault),
    });
    setAddressError("");
    setShowAddressForm(true);
  }

  function cancelAddressForm() {
    setShowAddressForm(false);
    setEditingAddressId(null);
    setAddress(blankAddress);
    setAddressError("");
  }

  async function saveAddress(event) {
    event.preventDefault();
    setAddressStatus("loading");
    setAddressError("");
    try {
      const payload = {
        ...address,
        label: address.label?.trim() || undefined,
        addressLine2: address.addressLine2?.trim() || undefined,
      };
      if (editingAddressId) {
        await accountService.updateAddress(editingAddressId, payload);
      } else {
        await accountService.addAddress(payload);
      }
      await dispatch(fetchAddresses()).unwrap();
      cancelAddressForm();
      setAddressStatus("succeeded");
    } catch (error) {
      setAddressError(error.message);
      setAddressStatus("failed");
    }
  }

  async function deleteAddress(id) {
    setAddressError("");
    try {
      await accountService.deleteAddress(id);
      await dispatch(fetchAddresses()).unwrap();
      if (editingAddressId === id) {
        cancelAddressForm();
      }
    } catch (error) {
      setAddressError(error.message);
    }
  }

  async function savePassword(event) {
    event.preventDefault();
    setPasswordError("");
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      setPasswordError("New password and confirmation do not match.");
      setPasswordStatus("failed");
      return;
    }
    setPasswordStatus("loading");
    try {
      await accountService.updatePassword({
        currentPassword: passwordForm.currentPassword,
        newPassword: passwordForm.newPassword,
      });
      setPasswordForm({ currentPassword: "", newPassword: "", confirmPassword: "" });
      setPasswordStatus("succeeded");
    } catch (error) {
      setPasswordError(error.message);
      setPasswordStatus("failed");
    }
  }

  function handleSignOut() {
    dispatch(signOut());
    navigate("/", { replace: true });
  }

  const navItems = [
    { id: "overview", label: "Overview", icon: LayoutGrid },
    { id: "profile", label: "Personal details", icon: UserRound },
    { id: "orders", label: "Recent orders", icon: Archive, count: orders.length },
    { id: "addresses", label: "Addresses", icon: MapPin },
    { id: "security", label: "Password & security", icon: Lock },
  ];

  const personalDetailsCard = (
    <section className="rounded-2xl border border-[#e2e5ea] bg-[#f4f5f7] p-6 sm:p-7">
      <CardHeader
        icon={UserRound}
        title="Personal details"
        subtitle="Your account information."
      />
      <form className="space-y-4" onSubmit={saveProfile}>
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label className="text-xs font-semibold text-[#2a2d33]" htmlFor="account-email">
              Email address
            </label>
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
              <CheckCircle2 size={13} strokeWidth={2.2} />
              Verified
            </span>
          </div>
          <input
            id="account-email"
            value={user?.email || ""}
            readOnly
            className="w-full cursor-not-allowed rounded-lg border border-[#dcdfe5] bg-[#e5e7ec] px-3.5 py-2.5 text-sm text-[#4e535d] focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className={labelTextClass} htmlFor="account-first-name">
              First name
            </label>
            <input
              id="account-first-name"
              required
              maxLength={100}
              value={profile.firstName}
              onChange={(event) =>
                setProfile((current) => ({ ...current, firstName: event.target.value }))
              }
              className={inputBaseClass}
            />
          </div>
          <div>
            <label className={labelTextClass} htmlFor="account-last-name">
              Last name
            </label>
            <input
              id="account-last-name"
              required
              maxLength={100}
              value={profile.lastName}
              onChange={(event) =>
                setProfile((current) => ({ ...current, lastName: event.target.value }))
              }
              className={inputBaseClass}
            />
          </div>
        </div>

        <div>
          <label className={labelTextClass} htmlFor="account-phone">
            Phone <span className="font-normal text-[#73777d]">(optional)</span>
          </label>
          <div className="relative">
            <Phone
              size={15}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6b7079]"
            />
            <input
              id="account-phone"
              type="tel"
              maxLength={30}
              placeholder="+1 (555) 000-0000"
              value={profile.phone || ""}
              onChange={(event) =>
                setProfile((current) => ({ ...current, phone: event.target.value }))
              }
              className={`${inputBaseClass} pl-10`}
            />
          </div>
        </div>

        {profileError && (
          <p className="rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-[#970d16]" role="alert">
            {profileError}
          </p>
        )}
        {profileStatus === "succeeded" && (
          <p className="rounded-lg bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700">
            Your details are saved.
          </p>
        )}

        <div className="pt-1">
          <button
            className="inline-flex cursor-pointer items-center justify-center rounded-lg bg-[#970d16] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#7d0a12] disabled:cursor-not-allowed disabled:opacity-60"
            type="submit"
            disabled={profileStatus === "loading"}
          >
            {profileStatus === "loading" ? "Saving…" : "Save details"}
          </button>
        </div>
      </form>
    </section>
  );

  const visibleOrders = activeTab === "orders" ? orders : orders.slice(0, 5);

  const recentOrdersCard = (
    <section className="flex flex-col rounded-2xl border border-[#e2e5ea] bg-[#f4f5f7] p-6 sm:p-7">
      <CardHeader
        icon={Archive}
        title="Recent orders"
        subtitle="Track orders and manage payment."
      />

      {ordersError && (
        <p className="mb-4 rounded-lg bg-red-50 px-3.5 py-2.5 text-xs font-medium text-[#970d16]">
          {ordersError}
        </p>
      )}

      {ordersStatus === "loading" && !orders.length && (
        <p className="py-6 text-center text-sm text-[#6a6f78]">Loading your orders…</p>
      )}

      {ordersStatus === "succeeded" && !orders.length && (
        <div className="flex flex-col items-center justify-center rounded-xl bg-[#e6e8ed] px-5 py-10 text-center">
          <span className="mb-3.5 flex h-11 w-11 items-center justify-center rounded-full bg-[#f5f6f8] text-[#666b75] shadow-xs">
            <Laptop size={19} strokeWidth={1.8} />
          </span>
          <h3 className="text-sm font-bold text-[#1f2228]">No orders yet</h3>
          <p className="mt-1.5 max-w-[230px] text-xs leading-relaxed text-[#6a6f78]">
            Find a laptop, desktop, or mini PC that fits your workflow.
          </p>
          <Link
            to="/products"
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-[#dcdfe5] bg-[#f7f8fa] px-4 py-2 text-xs font-semibold text-[#202124] transition hover:bg-white"
          >
            Browse laptops
            <ArrowRight size={13} />
          </Link>
        </div>
      )}

      {visibleOrders.length > 0 && (
        <div className="divide-y divide-[#e2e5ea] rounded-xl border border-[#e2e5ea] bg-white/70">
          {visibleOrders.map((order) => (
            <Link
              to={`/orders/${order.id}`}
              key={order.id}
              className="flex items-center justify-between gap-3 px-4 py-3.5 transition hover:bg-white"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-[#1f2228]">
                  {order.orderNumber}
                </p>
                <p className="mt-0.5 text-xs text-[#6a6f78]">
                  {new Date(order.createdAt).toLocaleDateString()} · {order.items.length}{" "}
                  {order.items.length === 1 ? "item" : "items"}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-3">
                <div className="text-right">
                  <p className="text-sm font-bold text-[#970d16]">
                    {formatAmount(order.totalAmount, order.currency)}
                  </p>
                  <p className="text-[11px] font-medium capitalize text-[#5f646d]">
                    {order.status.replaceAll("_", " ").toLowerCase()}
                  </p>
                </div>
                <ArrowRight size={15} className="text-[#8a8f98]" />
              </div>
            </Link>
          ))}
        </div>
      )}

      {activeTab !== "orders" && orders.length > 5 && (
        <button
          type="button"
          onClick={() => setActiveTab("orders")}
          className="mt-3 self-start text-xs font-semibold text-[#970d16] hover:underline"
        >
          View all {orders.length} orders →
        </button>
      )}

      <div className="mt-5 flex items-center justify-between gap-3 pt-1 text-xs">
        <span className="text-[#5c616a]">
          {cartItemCount > 0
            ? `${cartItemCount} ${cartItemCount === 1 ? "item" : "items"} waiting in your bag`
            : "Your bag is currently empty"}
        </span>
        <Link to="/cart" className="font-semibold text-[#970d16] hover:underline">
          View bag
        </Link>
      </div>
    </section>
  );

  const savedAddressesCard = (
    <section className="rounded-2xl border border-[#e2e5ea] bg-[#f4f5f7] p-6 sm:p-7">
      <CardHeader
        icon={MapPin}
        title="Saved addresses"
        subtitle="Shipping and billing destinations."
      />

      {(addressesError || addressError) && (
        <p
          className="mb-4 rounded-lg bg-red-50 px-3.5 py-2.5 text-xs font-medium text-[#970d16]"
          role="alert"
        >
          {addressError || addressesError}
        </p>
      )}

      {addressesStatus === "loading" && !addresses.length && (
        <p className="mb-4 text-sm text-[#6a6f78]">Loading saved addresses…</p>
      )}

      {!addresses.length && addressesStatus === "succeeded" && !showAddressForm && (
        <p className="mb-4 rounded-xl bg-[#e6e8ed] px-4 py-5 text-center text-xs text-[#6a6f78]">
          No saved addresses yet. Add one for faster checkout.
        </p>
      )}

      {addresses.length > 0 && (
        <div className="mb-4 space-y-3">
          {addresses.map((saved) => (
            <article
              key={saved.id}
              className="rounded-xl border border-[#e0e3e8] bg-[#eaedf2] px-4 py-3.5"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <strong className="text-sm font-bold text-[#1f2228]">
                    {saved.label || `${saved.firstName} ${saved.lastName}`}
                  </strong>
                  {saved.isDefault && (
                    <span className="rounded-full bg-[#ecd8da] px-2.5 py-0.5 text-[11px] font-semibold text-[#970d16]">
                      Default
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => startEditAddress(saved)}
                  className="cursor-pointer text-xs font-semibold text-[#970d16] hover:underline"
                >
                  Edit
                </button>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[#5c616a]">
                {saved.addressLine1}
                {saved.addressLine2 ? `, ${saved.addressLine2}` : ""}, {saved.city},{" "}
                {saved.state} {saved.postalCode}
              </p>
            </article>
          ))}
        </div>
      )}

      {!showAddressForm ? (
        <button
          type="button"
          onClick={startNewAddress}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#dcdfe5] bg-[#f7f8fa] px-4 py-2 text-xs font-semibold text-[#202124] transition hover:bg-white"
        >
          <Plus size={14} strokeWidth={2.2} />
          Add address
        </button>
      ) : (
        <form
          onSubmit={saveAddress}
          className="space-y-4 rounded-xl border border-[#dcdfe5] bg-white/75 p-4 sm:p-5"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#1f2228]">
              {editingAddressId ? "Edit address" : "New address"}
            </h3>
            <button
              type="button"
              onClick={cancelAddressForm}
              className="cursor-pointer text-xs font-medium text-[#6a6f78] hover:text-[#202124]"
            >
              Cancel
            </button>
          </div>

          <AddressFields address={address} setAddress={setAddress} />

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <button
              type="submit"
              disabled={addressStatus === "loading"}
              className="inline-flex cursor-pointer items-center justify-center rounded-lg bg-[#970d16] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#7d0a12] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {addressStatus === "loading"
                ? "Saving…"
                : editingAddressId
                  ? "Update address"
                  : "Save address"}
            </button>
            {editingAddressId && (
              <button
                type="button"
                onClick={() => deleteAddress(editingAddressId)}
                className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-[#970d16] hover:underline"
              >
                <Trash2 size={13} />
                Remove
              </button>
            )}
          </div>
        </form>
      )}
    </section>
  );

  const changePasswordCard = (
    <section className="rounded-2xl border border-[#e2e5ea] bg-[#f4f5f7] p-6 sm:p-7">
      <CardHeader
        icon={Lock}
        title="Change password"
        subtitle="Keep your account secure with a strong password."
      />
      <form className="space-y-4" onSubmit={savePassword}>
        <div>
          <label className={labelTextClass} htmlFor="current-password">
            Current password
          </label>
          <input
            id="current-password"
            type="password"
            autoComplete="current-password"
            minLength={1}
            maxLength={72}
            required
            placeholder="Enter current password"
            value={passwordForm.currentPassword}
            onChange={(event) =>
              setPasswordForm((current) => ({
                ...current,
                currentPassword: event.target.value,
              }))
            }
            className={inputBaseClass}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className={labelTextClass} htmlFor="new-password">
              New password
            </label>
            <input
              id="new-password"
              type="password"
              autoComplete="new-password"
              minLength={8}
              maxLength={72}
              required
              placeholder="Minimum 8 characters"
              value={passwordForm.newPassword}
              onChange={(event) =>
                setPasswordForm((current) => ({
                  ...current,
                  newPassword: event.target.value,
                }))
              }
              className={inputBaseClass}
            />
          </div>
          <div>
            <label className={labelTextClass} htmlFor="confirm-password">
              Confirm password
            </label>
            <input
              id="confirm-password"
              type="password"
              autoComplete="new-password"
              minLength={8}
              maxLength={72}
              required
              placeholder="Re-enter new password"
              value={passwordForm.confirmPassword}
              onChange={(event) =>
                setPasswordForm((current) => ({
                  ...current,
                  confirmPassword: event.target.value,
                }))
              }
              className={inputBaseClass}
            />
          </div>
        </div>

        {passwordError && (
          <p className="rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-[#970d16]" role="alert">
            {passwordError}
          </p>
        )}
        {passwordStatus === "succeeded" && (
          <p className="rounded-lg bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700">
            Your password has been changed.
          </p>
        )}

        <div className="pt-1">
          <button
            className="inline-flex cursor-pointer items-center justify-center rounded-lg border border-[#dcdfe5] bg-[#f7f8fa] px-5 py-2.5 text-sm font-semibold text-[#202124] transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-60"
            type="submit"
            disabled={passwordStatus === "loading"}
          >
            {passwordStatus === "loading" ? "Updating…" : "Update password"}
          </button>
        </div>
      </form>
    </section>
  );

  return (
    <main className="min-h-[calc(100vh-80px)] bg-[#eceef2] px-4 py-8 sm:px-6 md:py-10 lg:px-8">
      <div className="mx-auto max-w-[1320px]">
        {/* Top Heading Row */}
        <header className="mb-7 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#970d16]">
              Your Zohntronics Account
            </p>
            <h1 className="mt-1.5 text-3xl font-bold tracking-tight text-[#14161a] sm:text-[34px]">
              Hello, {user?.firstName || "there"}.
            </h1>
            <p className="mt-1.5 text-sm text-[#5c616a]">
              Manage your details, addresses, and recent orders in one place.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {user?.role === "ADMIN" && (
              <Link
                to="/admin"
                className="inline-flex items-center gap-2 rounded-lg border border-[#dcdfe5] bg-[#f4f5f7] px-4 py-2.5 text-xs font-semibold text-[#202124] transition hover:bg-white"
              >
                <Shield size={14} strokeWidth={2} />
                Open admin panel
                <ArrowRight size={13} />
              </Link>
            )}
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#dcdfe5] bg-[#f4f5f7] px-4 py-2.5 text-xs font-semibold text-[#202124] transition hover:bg-white"
            >
              <LogOut size={14} strokeWidth={2} />
              Sign out
            </button>
          </div>
        </header>

        {/* Main 3-Column Bento Grid */}
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
          {/* Left Sidebar */}
          <aside className="flex w-full shrink-0 flex-col gap-4 lg:w-[272px] xl:w-[285px]">
            {/* Profile Summary Card */}
            <div className="flex items-center gap-3.5 rounded-2xl border border-[#e2e5ea] bg-[#f4f5f7] p-5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#ecd8da] text-sm font-bold text-[#970d16]">
                {getInitials(user)}
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="truncate text-sm font-bold text-[#1c1e22]">
                    {fullName}
                  </span>
                  {user?.role === "ADMIN" && (
                    <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                      Admin
                    </span>
                  )}
                </div>
                <p className="mt-0.5 truncate text-xs text-[#6a6f78]">
                  {user?.email || ""}
                </p>
              </div>
            </div>

            {/* Navigation Card */}
            <nav
              aria-label="Account sections"
              className="rounded-2xl border border-[#e2e5ea] bg-[#f4f5f7] p-2.5"
            >
              <ul className="space-y-1">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => setActiveTab(item.id)}
                        className={`flex w-full cursor-pointer items-center justify-between rounded-xl px-3.5 py-2.5 text-left text-sm font-semibold transition ${
                          isActive
                            ? "bg-[#ead4d6] text-[#970d16]"
                            : "text-[#2c2f36] hover:bg-black/[0.04]"
                        }`}
                      >
                        <span className="flex items-center gap-3">
                          <Icon size={16} strokeWidth={2} />
                          {item.label}
                        </span>
                        {typeof item.count === "number" && (
                          <span
                            className={`text-xs font-bold ${
                              isActive ? "text-[#970d16]" : "text-[#4e535d]"
                            }`}
                          >
                            {item.count}
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </nav>

            {/* Hardware Support Card */}
            <div className="rounded-2xl border border-[#e2e5ea] bg-[#e7e9ee] p-5">
              <div className="flex items-center gap-2 text-sm font-bold text-[#1c1e22]">
                <Headset size={16} className="text-[#970d16]" strokeWidth={2} />
                Hardware support
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[#5c616a]">
                Need help with warranty coverage or bulk workstation orders?
              </p>
              <Link
                to="/contact"
                className="mt-3.5 inline-flex items-center gap-1 text-xs font-bold text-[#970d16] hover:underline"
              >
                Contact Zohntronics support
                <ArrowRight size={12} />
              </Link>
            </div>
          </aside>

          {/* Right Content Area */}
          <div className="min-w-0 flex-1">
            {activeTab === "overview" && (
              <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.22fr)_minmax(0,0.9fr)] xl:items-start">
                <div className="flex flex-col gap-5">
                  {personalDetailsCard}
                  {savedAddressesCard}
                </div>
                <div className="flex flex-col gap-5">
                  {recentOrdersCard}
                  {changePasswordCard}
                </div>
              </div>
            )}

            {activeTab === "profile" && personalDetailsCard}
            {activeTab === "orders" && recentOrdersCard}
            {activeTab === "addresses" && savedAddressesCard}
            {activeTab === "security" && changePasswordCard}
          </div>
        </div>
      </div>
    </main>
  );
}

function formatAmount(amount, currency) {
  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
    }).format(Number(amount));
  } catch {
    return `${currency} ${Number(amount).toLocaleString()}`;
  }
}
