-- =============================================================================
--  NEXUS — LOCK THE LOGIN TABLES (step 2 of 2)
--
--  ⚠️  ONLY run this AFTER you have added SUPABASE_SERVICE_ROLE_KEY in
--      Vercel → Project → Settings → Environment Variables, and redeployed.
--      Without that key the website cannot read these tables anymore and
--      nobody will be able to log in.
--
--  What it does: the public key (the one visible inside gangintel/gang.js)
--  can no longer read or change users, sessions or login attempts.
--  Only your server (with the secret service key) can.
--
--  To undo (if login breaks):
--    ALTER TABLE public.users          DISABLE ROW LEVEL SECURITY;
--    ALTER TABLE public.sessions       DISABLE ROW LEVEL SECURITY;
--    ALTER TABLE public.login_attempts DISABLE ROW LEVEL SECURITY;
-- =============================================================================

-- Remove any old "allow everything" rules on these tables
DO $$
DECLARE p record;
BEGIN
  FOR p IN
    SELECT policyname, tablename FROM pg_policies
    WHERE schemaname = 'public' AND tablename IN ('users', 'sessions', 'login_attempts', 'user_activity_log')
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', p.policyname, p.tablename);
  END LOOP;
END $$;

ALTER TABLE public.users             ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sessions          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.login_attempts    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_activity_log ENABLE ROW LEVEL SECURITY;
