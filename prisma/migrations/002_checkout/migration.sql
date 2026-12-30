ALTER TABLE "Order" ADD COLUMN "requestKey" TEXT, ADD COLUMN "requestDigest" TEXT;
CREATE UNIQUE INDEX "Order_requestKey_key" ON "Order"("requestKey");
CREATE INDEX "Order_userId_createdAt_idx" ON "Order"("userId","createdAt");
ALTER TABLE "Payment" ADD COLUMN "checkoutUrl" TEXT, ADD COLUMN "expiresAt" TIMESTAMP(3);
CREATE INDEX "Payment_status_expiresAt_idx" ON "Payment"("status","expiresAt");
ALTER TABLE "Shipment" ADD COLUMN "carrier" TEXT;
ALTER TABLE "Return" ADD COLUMN "receivedAt" TIMESTAMP(3), ADD COLUMN "restocked" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "ProductVariant" ADD CONSTRAINT "stock_nonnegative" CHECK ("stock" >= 0);
