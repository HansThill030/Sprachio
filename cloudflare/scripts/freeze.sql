-- Stops every write to the Sprachio data in Supabase; reading and signing in with a password go on. Signing in with Google stops:
-- there Supabase renews the profile name, which is a write. Undo: unfreeze.sql, or back.sql from migrate.mjs.
-- CREATE TRIGGER waits for writes that are under way, so after COMMIT nothing is left half done. After 10 s without the lock it gives up and changes nothing.
-- PostgREST ignores default_transaction_read_only, and functions run as the owner: only triggers stop both.
BEGIN;
SET LOCAL lock_timeout = '10s';
CREATE SCHEMA migration_freeze;
CREATE FUNCTION migration_freeze.stop() RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN RAISE EXCEPTION 'O Sprachio está mudando de casa. Seu texto continua nesta tela; tente mais tarde.' USING ERRCODE = 'PT503'; END $$;
GRANT USAGE ON SCHEMA migration_freeze TO PUBLIC;
DO $$ DECLARE t record; BEGIN
  FOR t IN SELECT c.oid::regclass AS name FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE c.relkind IN ('r','p') AND n.nspname IN ('public','private','sprach_ai_private') ORDER BY 1 LOOP
    EXECUTE format('CREATE TRIGGER migration_freeze BEFORE INSERT OR UPDATE OR DELETE OR TRUNCATE ON %s FOR EACH STATEMENT EXECUTE FUNCTION migration_freeze.stop()', t.name);
  END LOOP;
END $$;
-- Accounts: no new ones, no erased ones, no other e-mail. Signing in with a password updates other columns only.
CREATE TRIGGER migration_freeze BEFORE INSERT OR DELETE OR UPDATE OF email, email_confirmed_at, banned_until, deleted_at ON auth.users FOR EACH STATEMENT EXECUTE FUNCTION migration_freeze.stop();
COMMIT;
