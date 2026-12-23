import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import process from "node:process";

process.env.DATABASE_URL ||= "postgresql://test:test@localhost:5432/phonepe_test?schema=public";
const [{ createPhonePeService }, { default: AppError }] = await Promise.all([
  import("../src/services/phonepe.service.js"),
  import("../src/utils/app-error.js"),
]);

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

function makeHarness({
  ownerId = "user_1",
  amount = "1200.00",
  currency = "INR",
  status = "PENDING",
  envOverrides = {},
} = {}) {
  const records = new Map();
  const events = new Map();
  const statusEvents = [];
  let paymentSequence = 0;
  let transactionTail = Promise.resolve();
  const order = {
    id: "order_123",
    userId: ownerId,
    orderNumber: "ZOH-ORDER-123",
    status: "PENDING",
    paymentStatus: status,
    totalAmount: amount,
    currency,
    customerPhone: "+919876543210",
    paymentExpiresAt: new Date(Date.now() + 15 * 60 * 1000),
    notes: null,
  };
  const refreshPayments = () => {
    order.payments = [...records.values()]
      .filter((p) => p.orderId === order.id)
      .sort((a, b) => b.createdAt - a.createdAt);
  };
  const tx = {
    async $queryRaw(_strings, id, userId) {
      return id === order.id && userId === order.userId ? [{ id: order.id }] : [];
    },
    order: {
      async findFirst({ where }) {
        return where.id === order.id && where.userId === order.userId
          ? { ...order, payments: [...(order.payments || [])] }
          : null;
      },
      async update({ where, data }) {
        assert.equal(where.id, order.id);
        Object.assign(order, data);
        return order;
      },
    },
    payment: {
      async create({ data }) {
        paymentSequence += 1;
        const record = {
          id: `payment_${paymentSequence}`,
          providerOrderId: null,
          providerPaymentId: null,
          amountPaise: null,
          providerCheckoutUrl: null,
          checkoutStartedAt: null,
          failureReason: null,
          paidAt: null,
          createdAt: new Date(),
          ...data,
        };
        records.set(record.id, record);
        refreshPayments();
        return record;
      },
      async update({ where, data }) {
        const record = records.get(where.id);
        Object.assign(record, data);
        refreshPayments();
        return record;
      },
      async findFirst({ where, include }) {
        let payment;
        if (where.providerOrderId) {
          payment = [...records.values()].find((p) => p.provider === where.provider && p.providerOrderId === where.providerOrderId);
        } else if (where.order) {
          payment = [...records.values()]
            .filter((p) => p.provider === where.provider && p.orderId === where.order.id)
            .sort((a, b) => b.createdAt - a.createdAt)[0];
        } else {
          payment = [...records.values()].find(
            (p) => p.orderId === where.orderId && p.id !== where.id?.not && (!where.status?.in || where.status.in.includes(p.status)),
          );
        }
        if (where.order && where.order.userId !== order.userId) payment = null;
        return payment ? { ...payment, ...(include?.order ? { order: { ...order } } : {}) } : null;
      },
      async findMany({ where }) {
        return [...records.values()].filter((p) => p.orderId === where.orderId).map((p) => ({ ...p }));
      },
    },
    paymentWebhookEvent: {
      async findUnique({ where }) {
        return events.get(where.eventId) || null;
      },
      async create({ data }) {
        const row = { ...data, attempts: 1, processedAt: null };
        events.set(row.eventId, row);
        return row;
      },
      async update({ where, data }) {
        const row = events.get(where.eventId);
        if (data.attempts?.increment) row.attempts += data.attempts.increment;
        if (data.processedAt) row.processedAt = data.processedAt;
        return row;
      },
    },
    paymentStatusEvent: {
      async create({ data }) {
        statusEvents.push(data);
        return data;
      },
    },
  };
  const database = {
    async $transaction(callback) {
      const previous = transactionTail;
      let release;
      transactionTail = new Promise((resolve) => {
        release = resolve;
      });
      await previous;
      try {
        refreshPayments();
        return await callback(tx);
      } finally {
        release();
      }
    },
    payment: {
      async findUnique({ where }) {
        return records.get(where.id) || null;
      },
      async updateMany({ where, data }) {
        const p = records.get(where.id);
        if (!p || p.provider !== where.provider || (where.providerCheckoutUrl === null && p.providerCheckoutUrl !== null)) {
          return { count: 0 };
        }
        Object.assign(p, data);
        return { count: 1 };
      },
      async findFirst({ where }) {
        if (where.order.id !== order.id || where.order.userId !== order.userId) return null;
        return [...records.values()]
          .filter((p) => p.provider === where.provider && p.orderId === order.id)
          .sort((a, b) => b.createdAt - a.createdAt)[0] || null;
      },
    },
  };

  const environment = {
    PHONEPE_MERCHANT_ID: "M22TESTMERCHANT",
    PHONEPE_SALT_KEY: "11111111-2222-3333-4444-555555555555",
    PHONEPE_SALT_INDEX: "1",
    FRONTEND_URL: "https://zohntronics.com",
    ...envOverrides,
  };
  const calls = [];
  let payResponse = {
    ok: true,
    status: 200,
    json: async () => ({
      success: true,
      code: "PAYMENT_INITIATED",
      data: {
        merchantId: environment.PHONEPE_MERCHANT_ID,
        instrumentResponse: {
          type: "PAY_PAGE",
          redirectInfo: { url: "https://mercury-t2.phonepe.com/transact/pg?token=prod-test", method: "GET" },
        },
      },
    }),
  };
  let statusResponse = {
    ok: true,
    status: 200,
    json: async () => ({
      success: true,
      code: "PAYMENT_PENDING",
      data: {
        merchantId: environment.PHONEPE_MERCHANT_ID,
        merchantTransactionId: "ZT_payment_1",
        amount: 120000,
        state: "PENDING",
      },
    }),
  };
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    if (url.includes("/pg/v1/pay")) {
      const resolved = typeof payResponse === "function" ? await payResponse() : await payResponse;
      if (resolved instanceof Error) throw resolved;
      return resolved;
    }
    return statusResponse;
  };
  const service = createPhonePeService({ database, environment, fetchImpl });

  return {
    service,
    order,
    records,
    events,
    statusEvents,
    calls,
    environment,
    seedCheckoutPayment() {
      const payment = {
        id: "payment_checkout",
        orderId: order.id,
        provider: "phonepe",
        method: "CARD",
        amount,
        amountPaise: null,
        currency,
        status: "PENDING",
        providerOrderId: null,
        providerPaymentId: null,
        providerCheckoutUrl: null,
        checkoutStartedAt: null,
        failureReason: null,
        paidAt: null,
        createdAt: new Date(),
      };
      records.set(payment.id, payment);
      refreshPayments();
      return payment;
    },
    setPayResponse(value) {
      payResponse = value;
    },
    setStatusResponse(value) {
      statusResponse = value;
    },
    makeWebhook(code, state, transactionId, merchantOrderId, amountPaise = 120000) {
      const encoded = Buffer.from(
        JSON.stringify({
          success: state === "COMPLETED",
          code,
          data: {
            merchantId: environment.PHONEPE_MERCHANT_ID,
            merchantTransactionId: merchantOrderId,
            transactionId,
            amount: amountPaise,
            state,
          },
        }),
        "utf8",
      ).toString("base64");
      const sig = `${sha256(`${encoded}${environment.PHONEPE_SALT_KEY}`)}###${environment.PHONEPE_SALT_INDEX}`;
      return { raw: Buffer.from(JSON.stringify({ response: encoded })), sig };
    },
  };
}

const expectAppError = (promise, statusCode) =>
  assert.rejects(promise, (error) => error instanceof AppError && error.statusCode === statusCode);
const createSession = (h) => h.service.createPaymentSession("user_1", "order_123");

test("initiates production V1 checkout with valid X-VERIFY checksum and reuses hosted URL", async () => {
  const h = makeHarness();
  const a = await createSession(h);
  const b = await createSession(h);
  assert.equal(a.redirectUrl, "https://mercury-t2.phonepe.com/transact/pg?token=prod-test");
  assert.equal(a.paymentId, b.paymentId);
  assert.equal(h.calls.length, 1);
  assert.equal(h.calls[0].url, "https://api.phonepe.com/apis/hermes/pg/v1/pay");
  const body = JSON.parse(h.calls[0].init.body);
  const decoded = JSON.parse(Buffer.from(body.request, "base64").toString("utf8"));
  assert.equal(decoded.merchantId, "M22TESTMERCHANT");
  assert.equal(decoded.amount, 120000);
  assert.equal(
    h.calls[0].init.headers["X-VERIFY"],
    `${sha256(`${body.request}/pg/v1/pay${h.environment.PHONEPE_SALT_KEY}`)}###1`,
  );
  assert.equal([...h.records.values()][0].amountPaise, 120000n);
});

test("assigns a unique merchant order ID to the checkout payment created with the ecommerce order", async () => {
  const h = makeHarness();
  const payment = h.seedCheckoutPayment();
  const session = await createSession(h);
  assert.equal(session.paymentId, payment.id);
  assert.equal(payment.providerOrderId, `ZT_${payment.id}`);
  assert.equal(payment.amountPaise, 120000n);
});

test("serializes simultaneous checkout starts across a shared database", async () => {
  const h = makeHarness();
  let finishPay;
  h.setPayResponse(new Promise((resolve) => {
    finishPay = resolve;
  }));
  const first = createSession(h);
  await new Promise((resolve) => setImmediate(resolve));
  const second = createSession(h);
  await expectAppError(second, 409);
  assert.equal(h.calls.length, 1);
  finishPay({
    ok: true,
    status: 200,
    json: async () => ({
      success: true,
      data: { instrumentResponse: { redirectInfo: { url: "https://mercury-t2.phonepe.com/transact/pg?token=ok" } } },
    }),
  });
  await first;
});

test("converts decimal rupees exactly and rejects unsupported or invalid amount", async () => {
  const h = makeHarness({ amount: "1.15" });
  await createSession(h);
  const body = JSON.parse(h.calls[0].init.body);
  const decoded = JSON.parse(Buffer.from(body.request, "base64").toString("utf8"));
  assert.equal(decoded.amount, 115);
  await expectAppError(createSession(makeHarness({ amount: "0" })), 400);
  await expectAppError(createSession(makeHarness({ amount: "-1" })), 400);
  await expectAppError(createSession(makeHarness({ currency: "USD" })), 400);
});

test("rejects missing credentials, insecure non-local URL, and unauthorized order access", async () => {
  const missing = makeHarness({ envOverrides: { PHONEPE_SALT_KEY: "" } });
  await expectAppError(createSession(missing), 503);
  const insecure = makeHarness({ envOverrides: { FRONTEND_URL: "http://zohntronics.com" } });
  await expectAppError(createSession(insecure), 503);
  const other = makeHarness();
  await expectAppError(other.service.createPaymentSession("intruder", "order_123"), 404);
  await expectAppError(other.service.refreshPaymentStatus("intruder", "order_123"), 404);
  assert.equal(other.records.size, 0);
});

test("only marks an order successful after an authoritative PhonePe status response", async () => {
  const h = makeHarness();
  await createSession(h);
  const payment = [...h.records.values()][0];
  h.setStatusResponse({
    ok: true,
    status: 200,
    json: async () => ({
      success: true,
      code: "PAYMENT_SUCCESS",
      data: {
        merchantId: "M22TESTMERCHANT",
        merchantTransactionId: payment.providerOrderId,
        transactionId: "txn_1",
        amount: 120000,
        state: "COMPLETED",
      },
    }),
  });
  const result = await h.service.refreshPaymentStatus("user_1", "order_123");
  assert.equal(result.status, "SUCCEEDED");
  assert.equal(h.order.paymentStatus, "SUCCEEDED");
  assert.equal(h.order.status, "CONFIRMED");
  assert.deepEqual(h.statusEvents[0], {
    paymentId: "payment_1",
    orderId: "order_123",
    fromStatus: "PENDING",
    toStatus: "SUCCEEDED",
    source: "status_api",
    providerEventId: null,
  });
  const statusCall = h.calls.find((c) => c.url.includes("/pg/v1/status/"));
  const expectedPath = `/pg/v1/status/M22TESTMERCHANT/${payment.providerOrderId}`;
  assert.equal(statusCall.init.headers["X-VERIFY"], `${sha256(`${expectedPath}${h.environment.PHONEPE_SALT_KEY}`)}###1`);
  assert.equal(statusCall.init.headers["X-MERCHANT-ID"], "M22TESTMERCHANT");
});

test("keeps pending, failed, and cancelled payments from fulfilling an order", async (t) => {
  for (const [code, state, expected] of [
    ["PAYMENT_PENDING", "PENDING", "PENDING"],
    ["PAYMENT_ERROR", "FAILED", "FAILED"],
    ["PAYMENT_CANCELLED", "CANCELLED", "CANCELLED"],
  ]) {
    await t.test(state, async () => {
      const h = makeHarness();
      await createSession(h);
      const payment = [...h.records.values()][0];
      h.setStatusResponse({
        ok: true,
        status: 200,
        json: async () => ({
          success: false,
          code,
          data: {
            merchantId: "M22TESTMERCHANT",
            merchantTransactionId: payment.providerOrderId,
            amount: 120000,
            state,
          },
        }),
      });
      const result = await h.service.refreshPaymentStatus("user_1", "order_123");
      assert.equal(result.status, expected);
      assert.notEqual(h.order.status, "CONFIRMED");
    });
  }
});

test("rejects mismatched merchantId and amount on status verification", async () => {
  const h = makeHarness();
  await createSession(h);
  const payment = [...h.records.values()][0];
  h.setStatusResponse({
    ok: true,
    status: 200,
    json: async () => ({
      success: true,
      code: "PAYMENT_SUCCESS",
      data: {
        merchantId: "WRONG_MERCHANT",
        merchantTransactionId: payment.providerOrderId,
        transactionId: "txn_1",
        amount: 120000,
        state: "COMPLETED",
      },
    }),
  });
  await expectAppError(h.service.refreshPaymentStatus("user_1", "order_123"), 409);

  h.setStatusResponse({
    ok: true,
    status: 200,
    json: async () => ({
      success: true,
      code: "PAYMENT_SUCCESS",
      data: {
        merchantId: "M22TESTMERCHANT",
        merchantTransactionId: payment.providerOrderId,
        transactionId: "txn_1",
        amount: 120001,
        state: "COMPLETED",
      },
    }),
  });
  await expectAppError(h.service.refreshPaymentStatus("user_1", "order_123"), 409);
  assert.equal(h.order.paymentStatus, "PENDING");
});

test("validates webhook X-VERIFY in constant time, deduplicates, and never downgrades success", async () => {
  const h = makeHarness();
  await createSession(h);
  const payment = [...h.records.values()][0];
  const success = h.makeWebhook("PAYMENT_SUCCESS", "COMPLETED", "txn_webhook", payment.providerOrderId);
  await expectAppError(h.service.handleWebhook(success.raw, undefined, "forged###1"), 401);
  await h.service.handleWebhook(success.raw, undefined, success.sig);
  const duplicate = await h.service.handleWebhook(success.raw, undefined, success.sig);
  assert.equal(duplicate.duplicate, true);
  assert.equal(payment.status, "SUCCEEDED");
  assert.equal(h.order.paymentStatus, "SUCCEEDED");

  const fail = h.makeWebhook("PAYMENT_ERROR", "FAILED", null, payment.providerOrderId);
  await h.service.handleWebhook(fail.raw, undefined, fail.sig);
  assert.equal(payment.status, "SUCCEEDED");
  assert.equal(h.order.paymentStatus, "SUCCEEDED");
});

test("rejects untrusted redirect URLs and releases lock on 4xx rejection for safe retry", async () => {
  const badUrl = makeHarness();
  badUrl.setPayResponse({
    ok: true,
    status: 200,
    json: async () => ({
      success: true,
      data: { instrumentResponse: { redirectInfo: { url: "https://evil.example.com/phish" } } },
    }),
  });
  await expectAppError(createSession(badUrl), 502);

  const rejected = makeHarness();
  rejected.setPayResponse({
    ok: false,
    status: 401,
    json: async () => ({ success: false, code: "AUTHORIZATION_FAILED" }),
  });
  await expectAppError(createSession(rejected), 502);
  assert.equal([...rejected.records.values()][0].checkoutStartedAt, null);

  rejected.setPayResponse({
    ok: true,
    status: 200,
    json: async () => ({
      success: true,
      data: { instrumentResponse: { redirectInfo: { url: "https://mercury-t2.phonepe.com/transact/ok" } } },
    }),
  });
  const retry = await createSession(rejected);
  assert.equal(retry.redirectUrl, "https://mercury-t2.phonepe.com/transact/ok");

  const timeout = makeHarness();
  timeout.setPayResponse(new Error("network timeout"));
  await expectAppError(createSession(timeout), 502);
  assert.equal(timeout.calls.length, 1);
});
