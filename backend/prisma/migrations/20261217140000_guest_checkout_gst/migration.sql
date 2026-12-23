ALTER TABLE "Order"
  ALTER COLUMN "userId" DROP NOT NULL,
  ADD COLUMN "companyName" VARCHAR(200),
  ADD COLUMN "gstin" VARCHAR(15),
  ADD COLUMN "guestAccessTokenHash" VARCHAR(64),
  ADD COLUMN "guestCheckoutKey" VARCHAR(64),
  ADD COLUMN "guestCheckoutFingerprint" VARCHAR(64);

CREATE UNIQUE INDEX "Order_guestAccessTokenHash_key"
  ON "Order"("guestAccessTokenHash");
CREATE UNIQUE INDEX "Order_guestCheckoutKey_key"
  ON "Order"("guestCheckoutKey");
