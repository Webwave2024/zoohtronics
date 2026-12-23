import { createHash, timingSafeEqual } from "node:crypto";
import prisma from "../config/prisma.js";
import AppError from "../utils/app-error.js";

const PROVIDER = "phonepe";
const PHONEPE_PRODUCTION_URL = "https://api.phonepe.com/apis/hermes";
const PHONEPE_TIMEOUT_MS = 12_000;
const TERMINAL_SUCCESS = ["SUCCEEDED", "PARTIALLY_REFUNDED", "REFUNDED"];
const PROVIDER_STATES = Object.freeze({
  COMPLETED: "SUCCEEDED",
  FAILED: "FAILED",
  CANCELLED: "CANCELLED",
  PENDING: "PENDING",
});
const PAYMENT_TRANSITIONS = Object.freeze({
  PENDING: ["PROCESSING", "SUCCEEDED", "FAILED", "CANCELLED"],
  PROCESSING: ["SUCCEEDED", "FAILED", "CANCELLED"],
  FAILED: ["SUCCEEDED"],
  CANCELLED: ["SUCCEEDED"],
});

function sha256Hex(value) {
  return createHash("sha256").update(value).digest("hex");
}

function safeEqual(left, right) {
  if (typeof left !== "string" || typeof right !== "string") return false;
  const a = Buffer.from(left, "utf8");
  const b = Buffer.from(right, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

function isAllowedRedirectUrl(urlString) {
  let parsed;
  try {
    parsed = new URL(urlString);
  } catch {
    return null;
  }
  const host = parsed.hostname.toLowerCase();
  if (parsed.protocol !== "https:" || !(host === "phonepe.com" || host.endsWith(".phonepe.com"))) {
    return null;
  }
  return parsed;
}

function normalizeV1State(body) {
  const code = String(body?.code || "").toUpperCase();
  const state = String(body?.data?.state || "").toUpperCase();
  if (code === "PAYMENT_SUCCESS" && state === "COMPLETED") return "COMPLETED";
  if (state === "COMPLETED" && body?.success === true) return "COMPLETED";
  if (code === "PAYMENT_PENDING" || state === "PENDING") return "PENDING";
  if (code === "PAYMENT_CANCELLED" || state === "CANCELLED") return "CANCELLED";
  if (
    ["PAYMENT_ERROR", "PAYMENT_DECLINED", "TIMED_OUT", "BAD_REQUEST", "AUTHORIZATION_FAILED", "INTERNAL_SERVER_ERROR"].includes(code)
    || state === "FAILED"
  ) {
    return "FAILED";
  }
  return state || code || "UNKNOWN";
}

function normalizeV1Payload(body) {
  const data = body?.data || {};
  const state = normalizeV1State(body);
  const transactionId = data.transactionId || null;
  return {
    merchantId: data.merchantId || null,
    merchantOrderId: data.merchantTransactionId || null,
    state,
    amount: data.amount,
    errorCode: body?.code || null,
    detailedErrorCode: data.responseCode || body?.message || null,
    paymentDetails: transactionId ? [{ state, transactionId }] : [],
  };
}

export function createPhonePeService({
  database = prisma,
  environment = process.env,
  fetchImpl = globalThis.fetch,
} = {}) {
  function config() {
    const merchantId = (environment.PHONEPE_MERCHANT_ID || environment.PHONEPE_CLIENT_ID || "").trim();
    const saltKey = (environment.PHONEPE_SALT_KEY || environment.PHONEPE_CLIENT_SECRET || "").trim();
    const saltIndexRaw = (environment.PHONEPE_SALT_INDEX || environment.PHONEPE_CLIENT_VERSION || "").trim();
    const saltIndex = Number(saltIndexRaw);

    if (!merchantId || !saltKey || !Number.isSafeInteger(saltIndex) || saltIndex < 1) {
      throw new AppError(
        503,
        "PhonePe merchant ID, API/salt key, and salt index must be configured on the backend.",
      );
    }

    const frontendRaw = (environment.FRONTEND_URL || environment.CORS_ORIGIN || "").split(",")[0].trim();
    if (!frontendRaw) {
      throw new AppError(503, "FRONTEND_URL must be configured on the backend.");
    }
    let frontend;
    try {
      frontend = new URL(frontendRaw);
    } catch {
      throw new AppError(503, "FRONTEND_URL must be a valid website URL.");
    }
    const isLocalHttp = frontend.protocol === "http:" && ["localhost", "127.0.0.1"].includes(frontend.hostname);
    if (frontend.protocol !== "https:" && !isLocalHttp) {
      throw new AppError(503, "FRONTEND_URL must use HTTPS.");
    }

    let callbackUrl = null;
    if (environment.PHONEPE_CALLBACK_URL) {
      let parsedCb;
      try {
        parsedCb = new URL(environment.PHONEPE_CALLBACK_URL);
      } catch {
        throw new AppError(503, "PHONEPE_CALLBACK_URL must be a valid HTTPS URL.");
      }
      if (parsedCb.protocol !== "https:") {
        throw new AppError(503, "PHONEPE_CALLBACK_URL must use HTTPS.");
      }
      callbackUrl = parsedCb.toString();
    }

    return {
      merchantId,
      saltKey,
      saltIndex: String(saltIndex),
      baseUrl: PHONEPE_PRODUCTION_URL,
      frontendUrl: frontend.origin,
      callbackUrl,
    };
  }

  function toMinorUnits(amount, currency) {
    if (currency !== "INR") throw new AppError(400, "PhonePe checkout currently supports INR orders only.");
    const parts = String(amount).match(/^(0|[1-9]\d*)(?:\.(\d{1,2}))?$/);
    if (!parts) throw new AppError(400, "Order amount must be a valid rupee amount with no more than two decimal places.");
    const paise = BigInt(parts[1]) * 100n + BigInt((parts[2] || "").padEnd(2, "0"));
    if (paise < 100n || paise > BigInt(Number.MAX_SAFE_INTEGER)) {
      throw new AppError(400, "PhonePe requires an amount of at least ₹1.00 in whole paise.");
    }
    return Number(paise);
  }

  function providerError(error, operation) {
    console.error("PhonePe operation failed.", { operation, name: error?.name || "Error" });
    return new AppError(502, "PhonePe is temporarily unavailable. Check the payment status before retrying.");
  }

  async function releaseInitiationLock(paymentId) {
    try {
      await database.payment.updateMany({
        where: { id: paymentId, provider: PROVIDER, providerCheckoutUrl: null },
        data: { checkoutStartedAt: null },
      });
    } catch {
      // Preserve the original provider error.
    }
  }

  async function callPay(locked, settings) {
    const endpointPath = "/pg/v1/pay";
    const merchantUserId = String(locked.order.userId || `guest_${locked.order.id}`)
      .replace(/[^a-zA-Z0-9_-]/g, "")
      .slice(0, 36) || "guest";
    const digits = String(locked.order.customerPhone || "").replace(/\D/g, "");
    const payload = {
      merchantId: settings.merchantId,
      merchantTransactionId: locked.payment.providerOrderId,
      merchantUserId,
      amount: locked.amountPaise,
      redirectUrl: `${settings.frontendUrl}/orders/${encodeURIComponent(locked.order.id)}?payment=return`,
      redirectMode: "REDIRECT",
      ...(settings.callbackUrl ? { callbackUrl: settings.callbackUrl } : {}),
      ...(digits.length >= 10 ? { mobileNumber: digits.slice(-10) } : {}),
      paymentInstrument: { type: "PAY_PAGE" },
    };
    const base64Payload = Buffer.from(JSON.stringify(payload), "utf8").toString("base64");
    const checksum = `${sha256Hex(`${base64Payload}${endpointPath}${settings.saltKey}`)}###${settings.saltIndex}`;

    let httpResponse;
    try {
      httpResponse = await fetchImpl(`${settings.baseUrl}${endpointPath}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          "X-VERIFY": checksum,
        },
        body: JSON.stringify({ request: base64Payload }),
        signal: AbortSignal.timeout(PHONEPE_TIMEOUT_MS),
      });
    } catch (error) {
      throw providerError(error, "checkout initiation");
    }

    let body;
    try {
      body = await httpResponse.json();
    } catch (error) {
      throw providerError(error, "checkout initiation parse");
    }

    if (!httpResponse.ok || !body?.success) {
      console.error("PhonePe pay rejected.", {
        status: httpResponse.status,
        code: body?.code || "UNKNOWN",
      });
      if (httpResponse.status >= 400 && httpResponse.status < 500) {
        await releaseInitiationLock(locked.payment.id);
      }
      throw new AppError(502, "PhonePe could not start checkout. Verify PhonePe credentials and retry.");
    }

    const redirectUrl = body?.data?.instrumentResponse?.redirectInfo?.url;
    if (!redirectUrl) {
      await releaseInitiationLock(locked.payment.id);
      throw new AppError(502, "PhonePe did not return a valid checkout link.");
    }
    return { redirectUrl };
  }

  async function callStatus(merchantOrderId, settings) {
    const endpointPath = `/pg/v1/status/${encodeURIComponent(settings.merchantId)}/${encodeURIComponent(merchantOrderId)}`;
    const checksum = `${sha256Hex(`${endpointPath}${settings.saltKey}`)}###${settings.saltIndex}`;

    let httpResponse;
    try {
      httpResponse = await fetchImpl(`${settings.baseUrl}${endpointPath}`, {
        method: "GET",
        headers: {
          Accept: "application/json",
          "X-VERIFY": checksum,
          "X-MERCHANT-ID": settings.merchantId,
        },
        signal: AbortSignal.timeout(PHONEPE_TIMEOUT_MS),
      });
    } catch (error) {
      throw providerError(error, "status verification");
    }

    let body;
    try {
      body = await httpResponse.json();
    } catch (error) {
      throw providerError(error, "status parse");
    }

    if (!httpResponse.ok && httpResponse.status !== 400 && httpResponse.status !== 404) {
      throw providerError(new Error(`HTTP ${httpResponse.status}`), "status verification");
    }

    const normalized = normalizeV1Payload(body);
    if (normalized.merchantId && normalized.merchantId !== settings.merchantId) {
      throw new AppError(409, "PhonePe merchant ID does not match this account.");
    }
    return normalized;
  }

  async function createPaymentSession(userId, orderId) {
    const settings = config();
    const locked = await database.$transaction(async (tx) => {
      const rows = await tx.$queryRaw`SELECT "id" FROM "Order" WHERE "id" = ${orderId} AND "userId" = ${userId} FOR UPDATE`;
      if (!rows.length) throw new AppError(404, "Order not found.");
      const order = await tx.order.findFirst({
        where: { id: orderId, userId },
        include: { payments: { orderBy: { createdAt: "desc" } } },
      });
      if (order.paymentExpiresAt && order.paymentExpiresAt <= new Date()) {
        throw new AppError(409, "The payment window for this order has expired.");
      }
      if (!["PENDING", "PAYMENT_PROCESSING"].includes(order.status)) {
        throw new AppError(409, "This order is not awaiting payment.");
      }
      if (order.paymentStatus === "SUCCEEDED") {
        throw new AppError(409, "This order has already been paid.");
      }
      const amountPaise = toMinorUnits(order.totalAmount, order.currency);
      let payment = order.payments.find((entry) => entry.provider === PROVIDER && ["PENDING", "PROCESSING"].includes(entry.status));
      if (payment && payment.amountPaise == null) {
        payment = await tx.payment.update({ where: { id: payment.id }, data: { amountPaise: BigInt(amountPaise) } });
      }
      if (payment && !payment.providerOrderId) {
        payment = await tx.payment.update({ where: { id: payment.id }, data: { providerOrderId: `ZT_${payment.id}` } });
      }
      if (!payment) {
        payment = await tx.payment.create({
          data: {
            orderId: order.id,
            provider: PROVIDER,
            method: "CARD",
            amount: order.totalAmount,
            amountPaise: BigInt(amountPaise),
            currency: order.currency,
            status: "PENDING",
            checkoutStartedAt: new Date(),
          },
        });
        payment = await tx.payment.update({ where: { id: payment.id }, data: { providerOrderId: `ZT_${payment.id}` } });
        await tx.order.update({ where: { id: order.id }, data: { paymentStatus: "PENDING" } });
        console.info("PhonePe payment record created.", { orderId: order.id, paymentId: payment.id });
      } else if (payment.providerCheckoutUrl) {
        // Reuse completed checkout URL.
      } else if (payment.checkoutStartedAt) {
        throw new AppError(409, "Payment initiation is already in progress. Refresh this order before trying again.");
      } else {
        payment = await tx.payment.update({
          where: { id: payment.id },
          data: { amountPaise: BigInt(amountPaise), checkoutStartedAt: new Date() },
        });
      }
      return { order, payment, amountPaise };
    }, { isolationLevel: "Serializable" });

    return initiateCheckout(locked, settings);
  }

  async function initiateCheckout(locked, settings) {
    if (locked.payment.providerCheckoutUrl) {
      return {
        provider: PROVIDER,
        paymentId: locked.payment.id,
        merchantOrderId: locked.payment.providerOrderId,
        amountPaise: locked.amountPaise,
        currency: locked.payment.currency,
        redirectUrl: locked.payment.providerCheckoutUrl,
      };
    }

    console.info("PhonePe checkout initiation started.", {
      orderId: locked.order.id,
      paymentId: locked.payment.id,
      merchantOrderId: locked.payment.providerOrderId,
    });
    const response = await callPay(locked, settings);
    const redirect = isAllowedRedirectUrl(response?.redirectUrl);
    if (!redirect) throw new AppError(502, "PhonePe returned an unexpected checkout link.");

    await database.payment.updateMany({
      where: { id: locked.payment.id, provider: PROVIDER, providerCheckoutUrl: null },
      data: { providerCheckoutUrl: redirect.toString() },
    });
    const saved = await database.payment.findUnique({ where: { id: locked.payment.id } });
    return {
      provider: PROVIDER,
      paymentId: saved.id,
      merchantOrderId: saved.providerOrderId,
      amountPaise: locked.amountPaise,
      currency: saved.currency,
      redirectUrl: saved.providerCheckoutUrl,
    };
  }

  async function applyProviderStatus(tx, merchantOrderId, payload, source, providerEventId = null) {
    const targetStatus = PROVIDER_STATES[payload?.state];
    if (!targetStatus) throw new AppError(409, "PhonePe returned an unknown payment status.");
    const payment = await tx.payment.findFirst({
      where: { provider: PROVIDER, providerOrderId: merchantOrderId },
      include: { order: true },
    });
    if (!payment) throw new AppError(404, "PhonePe order was not found.");
    const amountPaise = payment.amountPaise == null
      ? toMinorUnits(payment.amount, payment.currency)
      : Number(payment.amountPaise);
    if (!Number.isSafeInteger(payload.amount) || payload.amount !== amountPaise) {
      throw new AppError(409, "PhonePe payment amount does not match this order.");
    }
    if (payload.merchantOrderId && payload.merchantOrderId !== merchantOrderId) {
      throw new AppError(409, "PhonePe merchant order does not match this order.");
    }
    if (TERMINAL_SUCCESS.includes(payment.status)) {
      return { id: payment.id, status: payment.status, paidAt: payment.paidAt };
    }
    if (payment.status === targetStatus || !PAYMENT_TRANSITIONS[payment.status]?.includes(targetStatus)) {
      return { id: payment.id, status: payment.status, paidAt: payment.paidAt };
    }

    const completed = (payload.paymentDetails || []).filter((item) => item.state === "COMPLETED" && item.transactionId);
    const transactions = [...new Set(completed.map((item) => item.transactionId))];
    const transactionId = transactions[0] || (targetStatus === "SUCCEEDED" ? payload.paymentDetails?.[0]?.transactionId : null);
    if (targetStatus === "SUCCEEDED" && !transactionId) {
      throw new AppError(409, "PhonePe marked the payment complete without a transaction reference.");
    }
    if (transactionId && payment.providerPaymentId && payment.providerPaymentId !== transactionId) {
      throw new AppError(409, "A different PhonePe transaction is already linked to this payment.");
    }
    const anotherSuccess = targetStatus === "SUCCEEDED"
      ? await tx.payment.findFirst({
        where: { orderId: payment.orderId, id: { not: payment.id }, status: { in: TERMINAL_SUCCESS } },
        select: { id: true },
      })
      : null;

    await tx.payment.update({
      where: { id: payment.id },
      data: {
        status: targetStatus,
        ...(transactionId ? { providerPaymentId: transactionId } : {}),
        failureReason: targetStatus === "FAILED"
          ? payload.detailedErrorCode || payload.errorCode || "Payment failed at PhonePe."
          : null,
        ...(targetStatus === "SUCCEEDED" ? { paidAt: new Date() } : {}),
      },
    });
    if (payment.status !== targetStatus) {
      await tx.paymentStatusEvent.create({
        data: {
          paymentId: payment.id,
          orderId: payment.orderId,
          fromStatus: payment.status,
          toStatus: targetStatus,
          source,
          providerEventId,
        },
      });
      console.info("PhonePe payment state changed.", {
        orderId: payment.orderId,
        paymentId: payment.id,
        from: payment.status,
        to: targetStatus,
      });
    }

    const payments = await tx.payment.findMany({ where: { orderId: payment.orderId } });
    const paymentStatus = payments.some((entry) => entry.id === payment.id ? targetStatus === "SUCCEEDED" : TERMINAL_SUCCESS.includes(entry.status))
      ? "SUCCEEDED"
      : payments.some((entry) => entry.id === payment.id ? targetStatus === "PROCESSING" : entry.status === "PROCESSING")
        ? "PROCESSING"
        : payments.some((entry) => entry.id === payment.id ? targetStatus === "PENDING" : entry.status === "PENDING")
          ? "PENDING"
          : payments.every((entry) => entry.id === payment.id ? targetStatus === "CANCELLED" : entry.status === "CANCELLED")
            ? "CANCELLED"
            : "FAILED";
    const lateOrDuplicate = targetStatus === "SUCCEEDED"
      && (payment.order.status === "CANCELLED" || Boolean(anotherSuccess) || transactions.length > 1);

    await tx.order.update({
      where: { id: payment.orderId },
      data: {
        paymentStatus,
        ...(paymentStatus === "SUCCEEDED" ? { paymentExpiresAt: null } : {}),
        ...(paymentStatus === "SUCCEEDED" && ["PENDING", "PAYMENT_PROCESSING"].includes(payment.order.status) ? { status: "CONFIRMED" } : {}),
        ...(paymentStatus === "PROCESSING" && payment.order.status === "PENDING" ? { status: "PAYMENT_PROCESSING" } : {}),
        ...(lateOrDuplicate ? {
          notes: [
            payment.order.notes,
            "PhonePe reported a completed payment after cancellation, another capture, or multiple completed attempts; refund review is required.",
          ].filter(Boolean).join("\n"),
        } : {}),
      },
    });
    return { id: payment.id, status: targetStatus, providerPaymentId: transactionId, refundRequired: lateOrDuplicate };
  }

  async function refreshPaymentStatus(userId, orderId) {
    const payment = await database.payment.findFirst({
      where: { provider: PROVIDER, order: { id: orderId, userId } },
      orderBy: { createdAt: "desc" },
    });
    if (!payment) throw new AppError(404, "PhonePe payment was not found for this order.");
    if (!payment.providerOrderId) throw new AppError(409, "PhonePe order reference has not been created yet.");
    if (TERMINAL_SUCCESS.includes(payment.status)) {
      return { id: payment.id, status: payment.status, paidAt: payment.paidAt };
    }
    const settings = config();
    const status = await callStatus(payment.providerOrderId, settings);
    return database.$transaction(
      (tx) => applyProviderStatus(tx, payment.providerOrderId, status, "status_api"),
      { isolationLevel: "Serializable" },
    );
  }

  function hashGuestToken(token) {
    if (typeof token !== "string" || token.length < 32 || token.length > 256) {
      throw new AppError(404, "Order not found.");
    }
    return sha256Hex(token);
  }

  async function createGuestPaymentSession(orderId, guestAccessToken) {
    const tokenHash = hashGuestToken(guestAccessToken);
    const settings = config();
    const locked = await database.$transaction(async (tx) => {
      const rows = await tx.$queryRaw`SELECT "id" FROM "Order" WHERE "id" = ${orderId} AND "userId" IS NULL AND "guestAccessTokenHash" = ${tokenHash} FOR UPDATE`;
      if (!rows.length) throw new AppError(404, "Order not found.");
      const order = await tx.order.findFirst({
        where: { id: orderId, userId: null, guestAccessTokenHash: tokenHash },
        include: { payments: { orderBy: { createdAt: "desc" } } },
      });
      if (order.paymentExpiresAt && order.paymentExpiresAt <= new Date()) {
        throw new AppError(409, "The payment window for this order has expired.");
      }
      if (!["PENDING", "PAYMENT_PROCESSING"].includes(order.status)) {
        throw new AppError(409, "This order is not awaiting payment.");
      }
      if (order.paymentStatus === "SUCCEEDED") {
        throw new AppError(409, "This order has already been paid.");
      }
      const amountPaise = toMinorUnits(order.totalAmount, order.currency);
      let payment = order.payments.find((entry) => entry.provider === PROVIDER && ["PENDING", "PROCESSING"].includes(entry.status));
      if (!payment) throw new AppError(404, "PhonePe payment was not found for this order.");
      if (payment.amountPaise == null || !payment.providerOrderId) {
        payment = await tx.payment.update({
          where: { id: payment.id },
          data: {
            amountPaise: BigInt(amountPaise),
            ...(!payment.providerOrderId ? { providerOrderId: `ZT_${payment.id}` } : {}),
          },
        });
      }
      if (payment.providerCheckoutUrl) return { order, payment, amountPaise };
      if (payment.checkoutStartedAt) {
        throw new AppError(409, "Payment initiation is already in progress. Refresh this order before trying again.");
      }
      payment = await tx.payment.update({ where: { id: payment.id }, data: { checkoutStartedAt: new Date() } });
      return { order, payment, amountPaise };
    }, { isolationLevel: "Serializable" });
    return initiateCheckout(locked, settings);
  }

  async function refreshGuestPaymentStatus(orderId, guestAccessToken) {
    const tokenHash = hashGuestToken(guestAccessToken);
    const payment = await database.payment.findFirst({
      where: { provider: PROVIDER, order: { id: orderId, userId: null, guestAccessTokenHash: tokenHash } },
      orderBy: { createdAt: "desc" },
    });
    if (!payment) throw new AppError(404, "PhonePe payment was not found for this order.");
    if (!payment.providerOrderId) throw new AppError(409, "PhonePe order reference has not been created yet.");
    if (TERMINAL_SUCCESS.includes(payment.status)) {
      return { id: payment.id, status: payment.status, paidAt: payment.paidAt };
    }
    const settings = config();
    const status = await callStatus(payment.providerOrderId, settings);
    return database.$transaction(
      (tx) => applyProviderStatus(tx, payment.providerOrderId, status, "status_api"),
      { isolationLevel: "Serializable" },
    );
  }

  async function handleWebhook(rawBody, _authorization, xVerify) {
    if (!Buffer.isBuffer(rawBody) || rawBody.length > 262144) {
      throw new AppError(400, "PhonePe webhook body must be raw JSON within the request size limit.");
    }
    const settings = config();
    let envelope;
    try {
      envelope = JSON.parse(rawBody.toString("utf8"));
    } catch {
      throw new AppError(400, "PhonePe webhook body must be valid JSON.");
    }
    if (typeof envelope?.response !== "string" || !envelope.response) {
      throw new AppError(400, "PhonePe webhook is missing response payload.");
    }

    const expectedSignature = `${sha256Hex(`${envelope.response}${settings.saltKey}`)}###${settings.saltIndex}`;
    if (!safeEqual(xVerify || "", expectedSignature)) {
      console.warn("PhonePe webhook signature verification failed.");
      throw new AppError(401, "PhonePe webhook authentication is invalid.");
    }

    let decoded;
    try {
      decoded = JSON.parse(Buffer.from(envelope.response, "base64").toString("utf8"));
    } catch {
      throw new AppError(400, "PhonePe webhook payload could not be decoded.");
    }

    const payload = normalizeV1Payload(decoded);
    if (payload.merchantId && payload.merchantId !== settings.merchantId) {
      throw new AppError(401, "PhonePe webhook merchant ID mismatch.");
    }
    const merchantOrderId = payload.merchantOrderId;
    if (!merchantOrderId || !payload.state || !Number.isSafeInteger(payload.amount)) {
      throw new AppError(400, "PhonePe webhook is missing payment details.");
    }

    const evt = String(decoded?.code || payload.state).toUpperCase();
    const digest = sha256Hex(rawBody);
    const eventId = sha256Hex(`${evt}:${digest}`);
    console.info("PhonePe webhook received.", { eventType: evt, eventId, merchantOrderId });

    return database.$transaction(async (tx) => {
      const existing = await tx.paymentWebhookEvent.findUnique({ where: { eventId } });
      if (existing?.processedAt) {
        console.info("Duplicate PhonePe webhook ignored.", { eventId });
        return { received: true, duplicate: true };
      }
      if (!existing) {
        await tx.paymentWebhookEvent.create({ data: { eventId, eventType: evt, payloadHash: digest } });
      } else {
        await tx.paymentWebhookEvent.update({ where: { eventId }, data: { attempts: { increment: 1 } } });
      }
      const result = await applyProviderStatus(tx, merchantOrderId, payload, "webhook", eventId);
      await tx.paymentWebhookEvent.update({ where: { eventId }, data: { processedAt: new Date() } });
      return { received: true, payment: result };
    }, { isolationLevel: "Serializable" });
  }

  return {
    createPaymentSession,
    refreshPaymentStatus,
    createGuestPaymentSession,
    refreshGuestPaymentStatus,
    handleWebhook,
  };
}

const phonepeService = createPhonePeService();
export const createPaymentSession = phonepeService.createPaymentSession;
export const refreshPaymentStatus = phonepeService.refreshPaymentStatus;
export const createGuestPaymentSession = phonepeService.createGuestPaymentSession;
export const refreshGuestPaymentStatus = phonepeService.refreshGuestPaymentStatus;
export const handleWebhook = phonepeService.handleWebhook;
