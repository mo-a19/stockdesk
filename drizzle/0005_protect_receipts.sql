-- Deliveries are part of the stock history, so they can't be edited either.
CREATE TRIGGER receipts_no_update BEFORE UPDATE ON "receipts"
FOR EACH ROW EXECUTE FUNCTION block_history_update();
--> statement-breakpoint
CREATE TRIGGER receipt_items_no_update BEFORE UPDATE ON "receipt_items"
FOR EACH ROW EXECUTE FUNCTION block_history_update();
