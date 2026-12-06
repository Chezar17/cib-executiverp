-- =============================================================================
--  NEXUS — INVESTIGATION REPORT v2 (court report link, new Section A / G)
--  Run ONCE in Supabase → SQL Editor → New query → paste everything → Run.
--  Safe to run again: it only adds what is missing.
-- =============================================================================

-- 1) New fields
ALTER TABLE public.investigation_reports
  ADD COLUMN IF NOT EXISTS public_key              text,        -- secret code in the court report link
  ADD COLUMN IF NOT EXISTS classification_suspects jsonb NOT NULL DEFAULT '[]'::jsonb,  -- Section A suspects
  ADD COLUMN IF NOT EXISTS lead_investigator_badge text,        -- Section A lead investigator (badge)
  ADD COLUMN IF NOT EXISTS report_date_completed   date,        -- Section G
  ADD COLUMN IF NOT EXISTS report_date_submitted   date,        -- Section G
  ADD COLUMN IF NOT EXISTS lead_signature          text,        -- Section G signature (PNG image)
  ADD COLUMN IF NOT EXISTS lead_signed_by          text,        -- who drew the signature
  ADD COLUMN IF NOT EXISTS lead_signed_at          timestamptz; -- when it was signed

-- 2) Give every existing report its own link code (48 random characters)
UPDATE public.investigation_reports
   SET public_key = replace(gen_random_uuid()::text, '-', '') || substr(replace(gen_random_uuid()::text, '-', ''), 1, 16)
 WHERE public_key IS NULL OR public_key = '';

-- 3) Every link code is different, and looking one up is fast
CREATE UNIQUE INDEX IF NOT EXISTS investigation_reports_public_key_idx
  ON public.investigation_reports (public_key);
