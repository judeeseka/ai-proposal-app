CREATE FUNCTION reject_activity_log_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'activity_logs is insert only';
END;
$$;
--> statement-breakpoint
CREATE TRIGGER activity_logs_insert_only
  BEFORE UPDATE OR DELETE OR TRUNCATE ON activity_logs
  FOR EACH STATEMENT EXECUTE FUNCTION reject_activity_log_change();
