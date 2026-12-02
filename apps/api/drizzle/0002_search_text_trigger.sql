CREATE OR REPLACE FUNCTION transactions_set_search_text() RETURNS trigger AS $$
BEGIN
  NEW.search_text := lower(unaccent(NEW.description));
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE TRIGGER transactions_search_text_trg
  BEFORE INSERT OR UPDATE OF description ON transactions
  FOR EACH ROW EXECUTE FUNCTION transactions_set_search_text();
