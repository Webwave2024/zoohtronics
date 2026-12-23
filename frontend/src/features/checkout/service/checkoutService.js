import { apiRequest } from "../../../shared/api/client";
import { getGuestOrderToken } from "./guestOrder";

export const checkoutService = {
  getAddresses() {
    return apiRequest("/account/addresses");
  },

  createAddress(body) {
    return apiRequest("/account/addresses", {
      method: "POST",
      body,
    });
  },

  getOrder(id, guestAccessToken = getGuestOrderToken(id)) {
    const path = guestAccessToken ? `/orders/guest/${encodeURIComponent(id)}` : `/orders/${encodeURIComponent(id)}`;
    return apiRequest(path, {
      ...(guestAccessToken ? { headers: { "x-guest-order-token": guestAccessToken } } : {}),
    });
  },

  getOrders() {
    return apiRequest("/orders?page=1&pageSize=50");
  },

  placeOrder(body) {
    return apiRequest("/orders/checkout", {
      method: "POST",
      body,
    });
  },

  placeGuestOrder(body, idempotencyKey) {
    return apiRequest("/orders/guest-checkout", {
      method: "POST",
      body,
      headers: { "idempotency-key": idempotencyKey },
    });
  },

  cancelOrder(id, guestAccessToken = getGuestOrderToken(id)) {
    const path = guestAccessToken ? `/orders/guest/${encodeURIComponent(id)}/cancel` : `/orders/${encodeURIComponent(id)}/cancel`;
    return apiRequest(path, {
      method: "POST",
      body: {},
      ...(guestAccessToken ? { headers: { "x-guest-order-token": guestAccessToken } } : {}),
    });
  },
};

export default checkoutService;
