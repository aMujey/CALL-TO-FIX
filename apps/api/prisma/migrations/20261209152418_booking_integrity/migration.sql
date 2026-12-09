-- Hard guarantees that the application layer cannot bypass.

CREATE EXTENSION IF NOT EXISTS btree_gist;

-- No two time-blocking appointments may overlap for the same technician (Part 7.1).
ALTER TABLE "Appointment"
  ADD CONSTRAINT appointment_no_overlap
  EXCLUDE USING gist (
    "technicianId" WITH =,
    tstzrange("blockStart", "blockEnd", '[)') WITH &&
  )
  WHERE ("technicianId" IS NOT NULL AND status IN ('PROPOSED', 'CONFIRMED', 'CHECKED_IN'));

ALTER TABLE "Appointment" ADD CONSTRAINT appointment_time_order CHECK ("endsAt" > "startsAt" AND "blockStart" <= "startsAt" AND "blockEnd" >= "endsAt");
ALTER TABLE "TechnicianAvailability" ADD CONSTRAINT availability_time_order CHECK ("endsAt" > "startsAt");

-- Money sanity.
ALTER TABLE "Payment" ADD CONSTRAINT payment_amount_positive CHECK (amount > 0);
ALTER TABLE "Refund" ADD CONSTRAINT refund_amount_positive CHECK (amount > 0);
ALTER TABLE "Invoice" ADD CONSTRAINT invoice_total_non_negative CHECK (total >= 0);
ALTER TABLE "Quotation" ADD CONSTRAINT quotation_total_non_negative CHECK (total >= 0);
ALTER TABLE "InvoiceItem" ADD CONSTRAINT invoice_item_values CHECK (quantity > 0 AND "unitPrice" >= 0 AND discount >= 0);
ALTER TABLE "QuotationItem" ADD CONSTRAINT quotation_item_values CHECK (quantity > 0 AND "unitPrice" >= 0 AND discount >= 0);

-- Stock can never go negative.
ALTER TABLE "InventoryItem" ADD CONSTRAINT inventory_stock_non_negative CHECK ("currentStock" >= 0);
ALTER TABLE "StockTransaction" ADD CONSTRAINT stock_tx_non_zero CHECK (quantity <> 0);

ALTER TABLE "CustomerFeedback" ADD CONSTRAINT feedback_rating_range CHECK (rating BETWEEN 1 AND 5);
ALTER TABLE "WorkingHours" ADD CONSTRAINT working_hours_weekday CHECK (weekday BETWEEN 0 AND 6);

-- Fast case-insensitive search.
CREATE INDEX customer_name_lower_idx ON "Customer" (lower(name));
