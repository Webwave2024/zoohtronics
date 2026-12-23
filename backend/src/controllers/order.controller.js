import * as orderService from "../services/order.service.js";
import * as phonepeService from "../services/phonepe.service.js";

function safeOrder(order) {
  if (!order) return order;
  const { guestAccessTokenHash, guestCheckoutKey, guestCheckoutFingerprint, ...result } = order;
  return result;
}

function safeOrderList(result) {
  return { ...result, items: result.items.map(safeOrder) };
}

async function checkout(req, res) {
  const order = safeOrder(await orderService.checkout(req.user, req.validated.body));
  return res.status(201).json({
    order,
    message: order.paymentStatus === "SUCCEEDED"
      ? "Order created with no payment due."
      : order.payments.some((payment) => payment.provider === "phonepe")
        ? "Order created. Start payment with the payment session endpoint."
        : "Order created. Cash on delivery was selected.",
  });
}

async function guestCheckout(req, res) {
  const result = await orderService.guestCheckout(req.validated.body, req.get("idempotency-key"));
  return res.status(201).json({ order: safeOrder(result.order), guestAccessToken: result.guestAccessToken });
}

async function getGuestOrder(req, res) {
  const order = safeOrder(await orderService.getGuestOrder(req.validated.params.id, req.get("x-guest-order-token")));
  return res.json({ order });
}

async function cancelGuestOrder(req, res) {
  const order = safeOrder(await orderService.cancelGuestOrder(req.validated.params.id, req.get("x-guest-order-token")));
  return res.json({ order });
}

async function createGuestPaymentSession(req, res) {
  const payment = await phonepeService.createGuestPaymentSession(req.validated.params.id, req.get("x-guest-order-token"));
  return res.status(201).json({ payment });
}

async function refreshGuestPaymentStatus(req, res) {
  const payment = await phonepeService.refreshGuestPaymentStatus(req.validated.params.id, req.get("x-guest-order-token"));
  return res.json({ payment });
}

async function listOrders(req, res) {
  const isAdmin = req.user.role === "ADMIN";
  return res.json(safeOrderList(await orderService.listOrders(req.user.id, isAdmin, req.validated.query)));
}

async function listAdminOrders(req, res) {
  return res.json(safeOrderList(await orderService.listAdminOrders(req.validated.query)));
}

async function getOrder(req, res) {
  const order = safeOrder(await orderService.getOrder(
    req.user.id,
    req.user.role === "ADMIN",
    req.validated.params.id,
  ));
  return res.json({ order });
}

async function cancelOrder(req, res) {
  const order = safeOrder(await orderService.cancelOrder(req.user.id, req.validated.params.id));
  return res.json({ order });
}

async function cancelAdminOrder(req, res) {
  const order = safeOrder(await orderService.cancelOrder(
    req.user.id,
    req.validated.params.id,
    true,
    req.user.id,
  ));
  return res.json({ order });
}

async function updateOrderStatus(req, res) {
  const order = safeOrder(await orderService.updateOrderStatus(
    req.validated.params.id,
    req.validated.body.status,
  ));
  return res.json({ order });
}

async function updatePaymentStatus(req, res) {
  const payment = await orderService.updatePaymentStatus(
    req.validated.params.paymentId,
    req.validated.body.status,
    req.validated.body.failureReason,
  );
  return res.json({ payment });
}

async function createShipment(req, res) {
  const shipment = await orderService.createShipment(
    req.validated.params.orderId,
    req.validated.body,
  );
  return res.status(201).json({ shipment });
}

async function updateShipment(req, res) {
  const shipment = await orderService.updateShipment(
    req.validated.params.shipmentId,
    req.validated.body,
  );
  return res.json({ shipment });
}

async function createPaymentSession(req, res) {
  const session = await phonepeService.createPaymentSession(req.user.id, req.validated.params.id);
  return res.status(201).json({ payment: session });
}

async function refreshPhonePePaymentStatus(req, res) {
  const result = await phonepeService.refreshPaymentStatus(req.user.id, req.validated.params.id);
  return res.json({ payment: result });
}

async function handlePhonePeWebhook(req, res) {
  const result = await phonepeService.handleWebhook(
    req.body,
    req.get("authorization"),
    req.get("x-verify"),
  );
  return res.json(result);
}

export {
  checkout,
  guestCheckout,
  getGuestOrder,
  cancelGuestOrder,
  createGuestPaymentSession,
  refreshGuestPaymentStatus,
  listOrders,
  listAdminOrders,
  getOrder,
  cancelOrder,
  cancelAdminOrder,
  updateOrderStatus,
  updatePaymentStatus,
  createShipment,
  updateShipment,
  createPaymentSession,
  refreshPhonePePaymentStatus,
  handlePhonePeWebhook,
};
