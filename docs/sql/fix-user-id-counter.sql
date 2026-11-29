-- =============================================================================
--  FIX: "A user with this badge already exists" when registering a NEW badge
--
--  Cause: the automatic id counter for public.users is behind the highest id
--  already in the table (users were added with fixed ids), so a new user gets
--  an id that is already taken.
--
--  Run once in Supabase → SQL Editor. Safe to run again any time.
-- =============================================================================

SELECT setval(
  pg_get_serial_sequence('public.users', 'id'),
  (SELECT COALESCE(MAX(id), 0) FROM public.users)
);

-- Check: next_id should be (highest id + 1)
SELECT MAX(id) AS highest_id, MAX(id) + 1 AS next_id FROM public.users;
