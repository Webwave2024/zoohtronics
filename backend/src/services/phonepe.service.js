import { timingSafeEqual, createHash } from "node:crypto";
import prisma from "../config/prisma.js";
import AppError from "../utils/app-error.js";

const PROVIDER = "phonepe";
const SANDBOX_API = "https://api-preprod.phonepe.com/apis/pg-sandbox";
const PRODUCTION_API = "https://api.phonepe.com/apis/pg";
const SANDBOX_AUTH = `${SANDBOX_API}/v1/oauth/token`;
const PRODUCTION_AUTH = "https://api.phonepe.com/apis/identity-manager/v1/oauth/token";
const REQUEST_TIMEOUT_MS = 12_000;
let cachedToken;
let tokenRequest;

function config() {
  const mode = (process.env.PHONEPE_ENV || "SANDBOX").toUpperCase();
  const clientId = process.env.PHONEPE_CLIENT_ID;
  const clientSecret = process.env.PHONEPE_CLIENT_SECRET;
  const clientVersion = process.env.PHONEPE_CLIENT_VERSION;
  const frontendUrl = process.env.FRONTEND_URL;
  if (!["SANDBOX", "PRODUCTION"].includes(mode)) {
    throw new AppError(503, "PHONEPE_ENV must be SANDBOX or PRODUCTION.");
  }
  if (!clientId || !clientSecret || !clientVersion || !frontendUrl) {
    throw new AppError(503, "PhonePe is not configured. Set its backend credentials and FRONTEND_URL.");
  }
  if (mode === "PRODUCTION" && (!process.env.PHONEPE_WEBHOOK_USERNAME || !process.env.PHONEPE_WEBHOOK_PASSWORD)) {
    throw new AppError(503, "Production PhonePe checkout requires webhook username and password configuration.");
  }
  let frontend;
  try {
    frontend = new URL(frontendUrl);
  } catch {
    throw new AppError(503, "FRONTEND_URL must be a valid website URL.");
  }
  const isLocal = ["localhost", "127.0.0.1"].includes(frontend.hostname);
  if (mode === "PRODUCTION" && frontend.protocol !== "https:") {
    throw new AppError(503, "PhonePe production requires an HTTPS FRONTEND_URL.");
  }
  if (mode === "SANDBOX" && frontend.protocol !== "https:" && !(frontend.protocol === "http:" && isLocal)) {
    throw new AppError(503, "Sandbox FRONTEND_URL must use HTTPS, except for localhost.");
  }
  return {
    mode,
    clientId,
    clientSecret,
    clientVersion,
    frontendUrl: frontend.origin,
    apiBase: mode === "PRODUCTION" ? PRODUCTION_API : SANDBOX_API,
    authUrl: mode === "PRODUCTION" ? PRODUCTION_AUTH : SANDBOX_AUTH,
  };
}

async function parseResponse(response) {
  const raw = await response.text();
  let data;
  try {
    data = raw ? JSON.parse(raw) : {};
  } catch {
    throw new AppError(502, "PhonePe returned an unreadable response. Please retry.");
  }
  if (!response.ok) {
    const error = new Error(`PhonePe request failed with HTTP ${response.status}.`);
    error.providerStatus = response.status;
    throw error;
  }
  return data;
}

async function request(url, options = {}) {
  try {
    const response = await fetch(url, {
      ...options,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    return await parseResponse(response);
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error("PhonePe authorization request could not be completed.", error.name);
    throw new AppError(502, "Could not authenticate with PhonePe. Please try again.");
  }
}

async function getAccessToken(forceRefresh = false) {
  const settings = config();
  const now = Math.floor(Date.now() / 1000);
  if (!forceRefresh && cachedToken && cachedToken.expiresAt > now + 60) {
    return cachedToken.value;
  }
  if (!tokenRequest) {
    tokenRequest = (async () => {
      const body = new URLSearchParams({
        client_id: settings.clientId,
        client_version: settings.clientVersion,
        client_secret: settings.clientSecret,
        grant_type: "client_credentials",
      });
      const result = await request(settings.authUrl, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body,
      });
      const expiresAt = Number(result.expires_at || (now + Number(result.expires_in || 0)));
      if (!result.access_token || !Number.isFinite(expiresAt) || expiresAt <= now) {
        throw new AppError(502, "PhonePe authorization returned an invalid token response.");
      }
      cachedToken = { value: result.access_token, expiresAt };
      return cachedToken.value;
    })().finally(() => { tokenRequest = undefined; });
  }
  return tokenRequest;
}

async function phonepeRequest(path, options = {}, canRefresh = true) {
  const settings = config();
  const token = await getAccessToken();
  let response;
  try {
    response = await fetch(`${settings.apiBase}${path}`, {
      ...options,
      headers: {
        authorization: `O-Bearer ${token}`,
        "content-type": "application/json",
        ...options.headers,
      },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    console.error("PhonePe API request could not be completed.", error.name);
    throw new AppError(502, "Could not reach PhonePe. Check the order status before retrying.");
  }
  if (response.status === 401 && canRefresh) {
    cachedToken = undefined;
    await getAccessToken(true);
    return phonepeRequest(path, options, false);
  }
  try {
    return await parseResponse(response);
  } catch (error) {
    console.error("PhonePe API returned an error.", error.providerStatus || "invalid-response");
    throw new AppError(502, "PhonePe could not process the request. Please retry.");
  }
}

function toMinorUnits(amount, currency) {
  if (currency !== "INR") throw new AppError(400, "PhonePe checkout currently supports INR orders only.");
  const minor = Number(amount) * 100;
  if (!Number.isSafeInteger(minor) || minor < 100) {
    throw new AppError(400, "PhonePe requires an order amount of at least ₹1.00 in whole paise.");
  }
  return minor;
}

function calculateOrderPaymentStatus(payments) {
  if (payments.some((payment) => payment.status === "SUCCEEDED")) return "SUCCEEDED";
  if (payments.some((payment) => payment.status === "PARTIALLY_REFUNDED")) return "PARTIALLY_REFUNDED";
  if (payments.some((payment) => payment.status === "REFUNDED")) return "REFUNDED";
  if (payments.some((payment) => payment.status === "PROCESSING")) return "PROCESSING";
  if (payments.some((payment) => payment.status === "PENDING")) return "PENDING";
  if (payments.length && payments.every((payment) => payment.status === "CANCELLED")) return "CANCELLED";
  return "FAILED";
}

async function createPaymentSession(userId, orderId) {
  const settings = config();
  const result = await prisma.$transaction(async (tx) => {
    const order = await tx.order.findFirst({
      where: { id: orderId, userId },
      include: { payments: { orderBy: { createdAt: "desc" } } },
    });
    if (!order) throw new AppError(404, "Order not found.");
    if (order.paymentExpiresAt && order.paymentExpiresAt <= new Date()) {
      throw new AppError(409, "The payment window for this order has expired.");
    }
    if (!["PENDING", "PAYMENT_PROCESSING"].includes(order.status)) {
      throw new AppError(409, "This order is not awaiting payment.");
    }
    if (order.paymentStatus === "SUCCEEDED") throw new AppError(409, "This order has already been paid.");
    const amount = toMinorUnits(order.totalAmount, order.currency);
    let payment = order.payments.find((entry) => entry.provider === PROVIDER && ["PENDING", "PROCESSING"].includes(entry.status));
    if (!payment) {
      payment = await tx.payment.create({
        data: {
          orderId: order.id,
          provider: PROVIDER,
          method: "CARD",
          amount: order.totalAmount,
          currency: order.currency,
          status: "PENDING",
        },
      });
      const merchantOrderId = `ZT_${payment.id}`;
      payment = await tx.payment.update({
        where: { id: payment.id },
        data: { providerOrderId: merchantOrderId },
      });
      await tx.order.update({ where: { id: order.id }, data: { paymentStatus: "PENDING" } });
    }
    return { order, payment, amount };
  }, { isolationLevel: "Serializable" });

  if (result.payment.providerCheckoutUrl) {
    return {
      provider: PROVIDER,
      paymentId: result.payment.id,
      merchantOrderId: result.payment.providerOrderId,
      redirectUrl: result.payment.providerCheckoutUrl,
    };
  }

  const now = Date.now();
  const remainingSeconds = result.order.paymentExpiresAt
    ? Math.floor((result.order.paymentExpiresAt.getTime() - now) / 1000)
    : 900;
  let response;
  try {
    response = await phonepeRequest("/checkout/v2/pay", {
      method: "POST",
      body: JSON.stringify({
        merchantOrderId: result.payment.providerOrderId,
        amount: result.amount,
        expireAfter: Math.max(300, Math.min(3600, remainingSeconds)),
        paymentFlow: {
          type: "PG_CHECKOUT",
          message: `Zohntronics order ${result.order.orderNumber}`,
          merchantUrls: {
            redirectUrl: `${settings.frontendUrl}/orders/${encodeURIComponent(result.order.id)}?payment=return`,
          },
        },
        disablePaymentRetry: false,
        metaInfo: { udf1: result.order.orderNumber },
      }),
    });
  } catch (error) {
    // Concurrent requests can race after PhonePe creates the checkout link.
    // Reuse the first request's persisted URL if it won that race.
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const saved = await prisma.payment.findUnique({ where: { id: result.payment.id }, select: { providerCheckoutUrl: true } });
      if (saved?.providerCheckoutUrl) {
        return { provider: PROVIDER, paymentId: result.payment.id, merchantOrderId: result.payment.providerOrderId, redirectUrl: saved.providerCheckoutUrl };
      }
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    throw error;
  }
  let redirect;
  try {
    redirect = new URL(response.redirectUrl);
  } catch {
    throw new AppError(502, "PhonePe did not return a valid checkout link. Retry from your order page.");
  }
  if (redirect.protocol !== "https:" || !redirect.hostname.endsWith(".phonepe.com")) {
    throw new AppError(502, "PhonePe returned an unexpected checkout link.");
  }
  await prisma.payment.updateMany({
    where: { id: result.payment.id, provider: PROVIDER, providerOrderId: result.payment.providerOrderId, providerCheckoutUrl: null },
    data: { providerCheckoutUrl: redirect.toString() },
  });
  const stored = await prisma.payment.findUnique({ where: { id: result.payment.id }, select: { providerCheckoutUrl: true } });
  if (!stored?.providerCheckoutUrl) throw new AppError(409, "Payment session changed. Refresh the order and retry.");
  return {
    provider: PROVIDER,
    paymentId: result.payment.id,
    merchantOrderId: result.payment.providerOrderId,
    redirectUrl: stored.providerCheckoutUrl,
  };
}

async function retrieveStatus(merchantOrderId) {
  const query = new URLSearchParams({ details: "true", errorContext: "true" });
  return phonepeRequest(`/checkout/v2/order/${encodeURIComponent(merchantOrderId)}/status?${query}`);
}

async function applyProviderStatus(merchantOrderId, payload) {
  const stateMap = { COMPLETED: "SUCCEEDED", FAILED: "FAILED", CANCELLED: "CANCELLED", PENDING: "PENDING" };
  const targetStatus = stateMap[payload?.state];
  if (!targetStatus) throw new AppError(409, "PhonePe returned an unknown payment status.");
  return prisma.$transaction(async (tx) => {
    const payment = await tx.payment.findFirst({
      where: { provider: PROVIDER, providerOrderId: merchantOrderId },
      include: { order: true },
    });
    if (!payment) throw new AppError(404, "PhonePe order was not found.");
    if (Number(payload.amount) !== toMinorUnits(payment.amount, payment.currency)) {
      throw new AppError(409, "PhonePe payment amount does not match this order.");
    }
    if (payload.merchantOrderId && payload.merchantOrderId !== merchantOrderId) {
      throw new AppError(409, "PhonePe merchant order does not match this order.");
    }
    const completedTransactions = (payload.paymentDetails || [])
      .filter((detail) => detail.state === "COMPLETED" && detail.transactionId)
      .map((detail) => detail.transactionId);
    const hasMultipleCaptures = new Set(completedTransactions).size > 1;
    if (["SUCCEEDED", "PARTIALLY_REFUNDED", "REFUNDED"].includes(payment.status)) {
      if (hasMultipleCaptures) {
        await tx.order.update({
          where: { id: payment.orderId },
          data: { notes: [payment.order.notes, "PhonePe reports multiple completed transaction attempts; refund review is required."].filter(Boolean).join("\n") },
        });
      }
      return { id: payment.id, status: payment.status, paidAt: payment.paidAt, refundRequired: hasMultipleCaptures };
    }
    if (["FAILED", "CANCELLED"].includes(payment.status) && targetStatus !== "SUCCEEDED") {
      return { id: payment.id, status: payment.status, paidAt: payment.paidAt };
    }
    const completedDetail = (payload.paymentDetails || []).find((detail) => detail.state === "COMPLETED" && detail.transactionId);
    const transactionId = completedDetail?.transactionId || (targetStatus === "SUCCEEDED" ? payload.paymentDetails?.[0]?.transactionId : null);
    if (targetStatus === "SUCCEEDED" && !transactionId) {
      throw new AppError(409, "PhonePe marked the payment complete without a transaction reference.");
    }
    if (transactionId && payment.providerPaymentId && payment.providerPaymentId !== transactionId) {
      throw new AppError(409, "A different PhonePe transaction is already linked to this order.");
    }
    const anotherSuccess = targetStatus === "SUCCEEDED"
      ? await tx.payment.findFirst({
          where: { orderId: payment.orderId, id: { not: payment.id }, status: { in: ["SUCCEEDED", "PARTIALLY_REFUNDED", "REFUNDED"] } },
          select: { id: true },
        })
      : null;
    await tx.payment.update({
      where: { id: payment.id },
      data: {
        status: targetStatus,
        ...(transactionId ? { providerPaymentId: transactionId } : {}),
        failureReason: targetStatus === "FAILED"
          ? payload.paymentDetails?.find((detail) => detail.state === "FAILED")?.detailedErrorCode || "Payment failed at PhonePe."
          : null,
        ...(targetStatus === "SUCCEEDED" ? { paidAt: new Date() } : {}),
      },
    });
    const payments = await tx.payment.findMany({ where: { orderId: payment.orderId } });
    const paymentStatus = calculateOrderPaymentStatus(payments);
    const lateOrDuplicateSuccess = paymentStatus === "SUCCEEDED" && (payment.order.status === "CANCELLED" || anotherSuccess || hasMultipleCaptures);
    await tx.order.update({
      where: { id: payment.orderId },
      data: {
        paymentStatus,
        ...(paymentStatus === "SUCCEEDED" ? { paymentExpiresAt: null } : {}),
        ...(paymentStatus === "SUCCEEDED" && ["PENDING", "PAYMENT_PROCESSING"].includes(payment.order.status)
          ? { status: "CONFIRMED" }
          : paymentStatus === "PROCESSING" && payment.order.status === "PENDING"
            ? { status: "PAYMENT_PROCESSING" }
            : {}),
        ...(lateOrDuplicateSuccess ? {
          notes: [payment.order.notes, hasMultipleCaptures
            ? "PhonePe reports multiple completed transaction attempts; refund review is required."
            : "PhonePe captured payment after cancellation or another payment attempt; refund review is required."].filter(Boolean).join("\n"),
        } : {}),
      },
    });
    return { id: payment.id, status: targetStatus, providerPaymentId: transactionId, refundRequired: Boolean(lateOrDuplicateSuccess) };
  }, { isolationLevel: "Serializable" });
}

async function refreshPaymentStatus(userId, orderId) {
  const payment = await prisma.payment.findFirst({
    where: { provider: PROVIDER, order: { id: orderId, userId } },
    orderBy: { createdAt: "desc" },
  });
  if (!payment) throw new AppError(404, "PhonePe payment was not found for this order.");
  if (!payment.providerOrderId) throw new AppError(409, "PhonePe order reference is missing.");
  if (["SUCCEEDED", "PARTIALLY_REFUNDED", "REFUNDED"].includes(payment.status)) {
    return { id: payment.id, status: payment.status, paidAt: payment.paidAt };
  }
  const status = await retrieveStatus(payment.providerOrderId);
  return applyProviderStatus(payment.providerOrderId, status);
}

function constantTimeStringEqual(expected, received) {
  if (typeof received !== "string" || !received) return false;
  const left = Buffer.from(expected, "utf8");
  const right = Buffer.from(received, "utf8");
  return left.length === right.length && timingSafeEqual(left, right);
}

async function handleWebhook(rawBody, authorization) {
  if (!Buffer.isBuffer(rawBody)) throw new AppError(400, "PhonePe webhook body must be raw JSON.");
  const username = process.env.PHONEPE_WEBHOOK_USERNAME;
  const password = process.env.PHONEPE_WEBHOOK_PASSWORD;
  if (!username || !password) throw new AppError(503, "PhonePe webhook authentication is not configured.");
  const expected = createHash("sha256").update(`${username}:${password}`).digest("hex");
  if (!constantTimeStringEqual(expected, authorization)) throw new AppError(401, "PhonePe webhook authorization is invalid.");
  let event;
  try {
    event = JSON.parse(rawBody.toString("utf8"));
  } catch {
    throw new AppError(400, "PhonePe webhook body contains invalid JSON.");
  }
  if (!["checkout.order.completed", "checkout.order.failed"].includes(event.event)) {
    return { received: true, ignored: true };
  }
  const payload = event.payload;
  if (!payload?.merchantOrderId || !payload.state || !Number.isSafeInteger(payload.amount)) {
    throw new AppError(400, "PhonePe webhook is missing order payment details.");
  }
  await applyProviderStatus(payload.merchantOrderId, payload);
  return { received: true };
}

export { createPaymentSession, refreshPaymentStatus, handleWebhook };
