ALTER TABLE "Payment"
  ADD COLUMN "amountPaise" BIGINT,
  ADD COLUMN "checkoutStartedAt" TIMESTAMP(3);

CREATE TABLE "PaymentWebhookEvent" (
  "eventId" VARCHAR(64) NOT NULL,
  "eventType" VARCHAR(100) NOT NULL,
  "payloadHash" VARCHAR(64) NOT NULL,
  "attempts" INTEGER NOT NULL DEFAULT 1,
  "processedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PaymentWebhookEvent_pkey" PRIMARY KEY ("eventId")
);

CREATE INDEX "PaymentWebhookEvent_processedAt_createdAt_idx"
  ON "PaymentWebhookEvent"("processedAt", "createdAt");

CREATE INDEX "Payment_provider_status_createdAt_idx"
  ON "Payment"("provider", "status", "createdAt");

CREATE TABLE "PaymentStatusEvent" (
  "id" TEXT NOT NULL,
  "paymentId" TEXT NOT NULL,
  "orderId" TEXT NOT NULL,
  "fromStatus" "PaymentStatus",
  "toStatus" "PaymentStatus" NOT NULL,
  "source" VARCHAR(30) NOT NULL,
  "providerEventId" VARCHAR(64),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PaymentStatusEvent_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "PaymentStatusEvent_paymentId_fkey" FOREIGN KEY ("paymentId")
    REFERENCES "Payment"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "PaymentStatusEvent_orderId_fkey" FOREIGN KEY ("orderId")
    REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "PaymentStatusEvent_providerEventId_key"
  ON "PaymentStatusEvent"("providerEventId");
CREATE INDEX "PaymentStatusEvent_paymentId_createdAt_idx"
  ON "PaymentStatusEvent"("paymentId", "createdAt");
CREATE INDEX "PaymentStatusEvent_orderId_createdAt_idx"
  ON "PaymentStatusEvent"("orderId", "createdAt");
