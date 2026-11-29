-- =============================================================================
--  NEXUS — ACCESS CONTROL (User Management → Access Control tab)
--  Run ONCE in Supabase → SQL Editor → New query → paste everything → Run.
--  Safe to run again.
--
--  Until this is run, the portal keeps using the built-in default rules
--  (the same rules as before), and the "Save" button on the Access Control
--  tab will say the table is missing.
-- =============================================================================

-- 1) Where the rules are stored (one row, id = 1)
CREATE TABLE IF NOT EXISTS public.access_rules (
  id          integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  rules       jsonb NOT NULL,
  updated_at  timestamptz NOT NULL DEFAULT now(),
  updated_by  text
);

-- Only the server (secret service key) may read or change it
ALTER TABLE public.access_rules ENABLE ROW LEVEL SECURITY;

-- 2) Remember who added each target / informant, so people with
--    "Contribute" can edit or delete the ones they added themselves.
--    (Older records have no owner — only "Manage" can change those.)
ALTER TABLE public.high_value_criminals ADD COLUMN IF NOT EXISTS created_by text;
ALTER TABLE public.informants           ADD COLUMN IF NOT EXISTS created_by text;

-- Check
SELECT 'access_rules ready' AS status, (SELECT count(*) FROM public.access_rules) AS saved_rule_rows;
