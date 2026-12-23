import express from "express";
import { z } from "zod";
import { rateLimit } from "express-rate-limit";
import * as orderController from "../controllers/order.controller.js";
import { authenticate, requireAdmin } from "../middleware/authenticate.js";
import validate from "../middleware/validate.js";
import asyncHandler from "../utils/async-handler.js";
import { emptyBody, pageQuery, paramsWithId } from "../validation/schemas.js";

const router = express.Router();
const checkoutLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Too many checkout attempts. Try again later." },
});
const paymentLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Too many payment attempts. Try again later." },
});
const paymentMethods = ["CARD", "UPI", "NET_BANKING", "WALLET", "CASH_ON_DELIVERY"];
const orderStatuses = [
  "PENDING",
  "PAYMENT_PROCESSING",
  "CONFIRMED",
  "PROCESSING",
  "SHIPPED",
  "DELIVERED",
  "CANCELLED",
];
const paymentStatuses = [
  "PENDING",
  "PROCESSING",
  "SUCCEEDED",
  "FAILED",
  "CANCELLED",
  "PARTIALLY_REFUNDED",
  "REFUNDED",
];
const shipmentStatuses = [
  "PENDING",
  "LABEL_CREATED",
  "IN_TRANSIT",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
  "FAILED",
  "RETURNED",
  "CANCELLED",
];

const gstFields = {
  companyName: z.string().trim().min(1).max(200).optional(),
  gstin: z.string().trim().toUpperCase().regex(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/, "Enter a valid 15-character GSTIN.").optional(),
};
const shippingAddress = z.object({
  firstName: z.string().trim().min(1).max(100),
  lastName: z.string().trim().min(1).max(100),
  phone: z.string().trim().min(8).max(30),
  addressLine1: z.string().trim().min(1).max(250),
  addressLine2: z.string().trim().max(250).optional(),
  city: z.string().trim().min(1).max(100),
  state: z.string().trim().min(1).max(100),
  postalCode: z.string().trim().min(4).max(20),
  countryCode: z.string().length(2).transform((value) => value.toUpperCase()),
});
const gstCheckoutRefinement = (data, context) => {
  if (Boolean(data.companyName) !== Boolean(data.gstin)) {
    context.addIssue({ code: "custom", message: "Enter both company name and GSTIN for a GST invoice." });
  }
};
const guestCheckoutBody = z.object({
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
  shippingAddress,
  items: z.array(z.object({ laptopId: z.string().min(1).max(100), quantity: z.number().int().min(1).max(20) })).min(1).max(30)
    .refine((items) => new Set(items.map((item) => item.laptopId)).size === items.length, "Each product can appear only once."),
  paymentMethod: z.enum(["CARD", "UPI", "CASH_ON_DELIVERY"]),
  ...gstFields,
}).superRefine(gstCheckoutRefinement);

const authenticatedCheckoutBody = z.object({
  shippingAddressId: z.string().min(1),
  billingAddressId: z.string().min(1).optional(),
  paymentMethod: z.enum(paymentMethods),
  couponCode: z.string().trim().min(1).max(40).optional(),
  ...gstFields,
}).superRefine(gstCheckoutRefinement);

const emptyOrderRequest = z.object({ body: emptyBody, params: paramsWithId, query: z.object({}) });

router.post(
  "/guest-checkout",
  checkoutLimiter,
  validate(z.object({ body: guestCheckoutBody, params: z.object({}), query: z.object({}) })),
  asyncHandler(orderController.guestCheckout),
);
router.get("/guest/:id", validate(emptyOrderRequest), asyncHandler(orderController.getGuestOrder));
router.post("/guest/:id/cancel", validate(emptyOrderRequest), asyncHandler(orderController.cancelGuestOrder));
router.post(
  "/guest/:id/payments/session",
  paymentLimiter,
  validate(z.object({ body: emptyBody, params: paramsWithId, query: z.object({}) })),
  asyncHandler(orderController.createGuestPaymentSession),
);
router.post(
  "/guest/:id/payments/status",
  paymentLimiter,
  validate(z.object({ body: emptyBody, params: paramsWithId, query: z.object({}) })),
  asyncHandler(orderController.refreshGuestPaymentStatus),
);

router.use(authenticate);
router.post(
  "/checkout",
  checkoutLimiter,
  validate(z.object({
    body: authenticatedCheckoutBody,
    params: z.object({}),
    query: z.object({}),
  })),
  asyncHandler(orderController.checkout),
);
router.post(
  "/:id/payments/session",
  paymentLimiter,
  validate(z.object({
    body: emptyBody,
    params: paramsWithId,
    query: z.object({}),
  })),
  asyncHandler(orderController.createPaymentSession),
);
router.post(
  "/:id/payments/status",
  paymentLimiter,
  validate(z.object({
    body: emptyBody,
    params: paramsWithId,
    query: z.object({}),
  })),
  asyncHandler(orderController.refreshPhonePePaymentStatus),
);
router.get(
  "/",
  validate(z.object({ body: emptyBody, params: z.object({}), query: pageQuery })),
  asyncHandler(orderController.listOrders),
);
router.get("/:id", validate(z.object({
  body: emptyBody,
  params: paramsWithId,
  query: z.object({}),
})), asyncHandler(orderController.getOrder));
router.post(
  "/:id/cancel",
  validate(z.object({ body: emptyBody, params: paramsWithId, query: z.object({}) })),
  asyncHandler(orderController.cancelOrder),
);

router.patch(
  "/admin/:id/status",
  requireAdmin,
  validate(z.object({
    body: z.object({ status: z.enum(orderStatuses) }),
    params: paramsWithId,
    query: z.object({}),
  })),
  asyncHandler(orderController.updateOrderStatus),
);
router.post(
  "/admin/:id/cancel",
  requireAdmin,
  validate(z.object({ body: emptyBody, params: paramsWithId, query: z.object({}) })),
  asyncHandler(orderController.cancelAdminOrder),
);
router.patch(
  "/admin/payments/:paymentId/status",
  requireAdmin,
  validate(z.object({
    body: z.object({
      status: z.enum(paymentStatuses),
      failureReason: z.string().max(2000).optional(),
    }),
    params: z.object({ paymentId: z.string().min(1) }),
    query: z.object({}),
  })),
  asyncHandler(orderController.updatePaymentStatus),
);
router.post(
  "/admin/:orderId/shipments",
  requireAdmin,
  validate(z.object({
    body: z.object({
      status: z.enum(shipmentStatuses).optional(),
      carrier: z.string().max(100).optional(),
      trackingNumber: z.string().max(200).optional(),
      trackingUrl: z.string().url().max(2048).optional(),
    }),
    params: z.object({ orderId: z.string().min(1) }),
    query: z.object({}),
  })),
  asyncHandler(orderController.createShipment),
);
router.patch(
  "/admin/shipments/:shipmentId",
  requireAdmin,
  validate(z.object({
    body: z.object({
      status: z.enum(shipmentStatuses).optional(),
      carrier: z.string().max(100).nullable().optional(),
      trackingNumber: z.string().max(200).nullable().optional(),
      trackingUrl: z.string().url().max(2048).nullable().optional(),
    }).refine((body) => Object.keys(body).length > 0, {
      message: "At least one shipment field is required.",
    }),
    params: z.object({ shipmentId: z.string().min(1) }),
    query: z.object({}),
  })),
  asyncHandler(orderController.updateShipment),
);

export default router;
