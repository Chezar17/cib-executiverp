-- =============================================================================
--  NEXUS — LOCK THE DATABASE (step 2 of 2)
--
--  ⚠️  ONLY run this AFTER you have:
--      1. added SUPABASE_SERVICE_ROLE_KEY in Vercel → Project → Settings →
--         Environment Variables (value: Supabase → Settings → API → service_role),
--      2. redeployed, and
--      3. uploaded the new Gang Intel page (public/gangintel/gang.js), which no
--         longer talks to the database directly.
--      Without the key the website cannot read the database and nobody can log in.
--
--  What it does: the public key (the one that used to be inside gang.js) can no
--  longer read or change ANY table. Only your server, with the secret service
--  key, can. Every page already goes through the server.
--
--  To undo (if something breaks), run:
--    DO $$ DECLARE t record; BEGIN
--      FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
--        EXECUTE format('ALTER TABLE public.%I DISABLE ROW LEVEL SECURITY', t.tablename);
--      END LOOP;
--    END $$;
-- =============================================================================

DO $$
DECLARE
  p record;
  t record;
BEGIN
  -- Remove old "allow everything" rules
  FOR p IN SELECT policyname, tablename FROM pg_policies WHERE schemaname = 'public' LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', p.policyname, p.tablename);
  END LOOP;

  -- Lock every table
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t.tablename);
  END LOOP;
END $$;

-- Check: every row should say true
SELECT tablename, rowsecurity FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename;
