-- Opens Supabase again. Only while nobody has worked in D1; otherwise use back.sql, which also brings that work home.
SET client_min_messages = warning;
DROP SCHEMA migration_freeze CASCADE;
