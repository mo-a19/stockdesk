-- Stock history can be added to, but never edited.
CREATE FUNCTION block_history_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Stock history cannot be changed';
END;
$$;
--> statement-breakpoint
CREATE TRIGGER stock_movements_no_update BEFORE UPDATE ON "stock_movements"
FOR EACH ROW EXECUTE FUNCTION block_history_update();
