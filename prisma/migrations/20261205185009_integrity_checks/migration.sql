-- Data-integrity CHECK constraints (Prisma does not model these; they are not touched by diffs).
ALTER TABLE "Product" ADD CONSTRAINT "Product_priceMinor_nonneg" CHECK ("priceMinor" >= 0);
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_quantity_pos" CHECK ("quantity" > 0);
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_unitPrice_nonneg" CHECK ("unitPriceMinor" >= 0);
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_lineTotal_consistent" CHECK ("lineTotalMinor" = "unitPriceMinor" * "quantity");
ALTER TABLE "Order" ADD CONSTRAINT "Order_total_nonneg" CHECK ("totalMinor" >= 0);
ALTER TABLE "Bill" ADD CONSTRAINT "Bill_total_nonneg" CHECK ("totalMinor" >= 0);
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_amount_nonneg" CHECK ("amountMinor" >= 0);
ALTER TABLE "Table" ADD CONSTRAINT "Table_capacity_pos" CHECK ("capacity" > 0);
ALTER TABLE "Subscription" ADD CONSTRAINT "Subscription_price_nonneg" CHECK ("monthlyPriceMinor" >= 0);
-- An open visit must carry its table id as the active key; a closed visit must not.
ALTER TABLE "TableSession" ADD CONSTRAINT "TableSession_active_key_consistent"
  CHECK (("status" = 'OPEN' AND "activeTableKey" = "tableId") OR ("status" = 'CLOSED' AND "activeTableKey" IS NULL));
