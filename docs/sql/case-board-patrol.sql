-- =============================================================================
--  NEXUS — CASE BOARD: CIB CASES vs PATROL CASES
--  Run ONCE in Supabase → SQL Editor → New query → paste everything → Run.
--  Safe to run again.
--
--  Adds a "case type" to every case:
--    'cib'    → made by a CIB member
--    'patrol' → made by a Patrol (non-CIB) member
-- =============================================================================

-- 1) New column (existing cases start as CIB cases)
ALTER TABLE public.cb_cases
  ADD COLUMN IF NOT EXISTS case_type text NOT NULL DEFAULT 'cib';

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'cb_cases_case_type_check') THEN
    ALTER TABLE public.cb_cases
      ADD CONSTRAINT cb_cases_case_type_check CHECK (case_type IN ('cib', 'patrol'));
  END IF;
END $$;

-- 2) Existing cases that were created by a non-CIB member become Patrol cases
UPDATE public.cb_cases c
   SET case_type = 'patrol'
  FROM public.users u
 WHERE u.badge = c.created_by
   AND COALESCE(u."CIB", false) = false
   AND c.case_type = 'cib';

-- 3) Faster board loading per tab
CREATE INDEX IF NOT EXISTS cb_cases_type_idx
  ON public.cb_cases (is_deleted, case_type, status, sort_order);
