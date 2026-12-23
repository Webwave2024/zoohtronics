const GUEST_ORDER_TOKEN_PREFIX = "zohntronics_guest_order_";

export function getGuestOrderToken(orderId) {
  try { return sessionStorage.getItem(`${GUEST_ORDER_TOKEN_PREFIX}${orderId}`); } catch { return null; }
}

export function saveGuestOrderToken(orderId, token) {
  try { sessionStorage.setItem(`${GUEST_ORDER_TOKEN_PREFIX}${orderId}`, token); } catch { /* session storage can be disabled */ }
}

export function createCheckoutKey() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
}
