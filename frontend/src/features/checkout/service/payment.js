import { apiRequest } from "../../../shared/api/client";
import { getGuestOrderToken } from "./guestOrder";

export async function startOnlinePayment({ order }) {
  const token = getGuestOrderToken(order.id);
  const path = token
    ? `/orders/guest/${encodeURIComponent(order.id)}/payments/session`
    : `/orders/${encodeURIComponent(order.id)}/payments/session`;
  const result = await apiRequest(path, {
    method: "POST",
    body: {},
    ...(token ? { headers: { "x-guest-order-token": token } } : {}),
  });
  if (result.payment?.provider !== "phonepe" || !result.payment.redirectUrl) {
    throw new Error("PhonePe did not return a secure checkout link. Retry from your order page.");
  }
  window.location.assign(result.payment.redirectUrl);
}
