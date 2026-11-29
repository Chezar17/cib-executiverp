-- =============================================================================
--  PICP UPDATE — lets a super admin delete registrations (incl. approved ones)
--  from the PICP page. Run ONCE in Supabase → SQL Editor (after picp.sql).
--  Safe to run again. Does not delete or change any existing data.
-- =============================================================================

-- The number can never be changed, and cannot be deleted from the Supabase table editor.
-- Only the super admin "Delete" button on the PICP page can remove it (through
-- picp_delete_certificate below). A removed number is never given to anyone again.
CREATE OR REPLACE FUNCTION public.picp_certificates_lock()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF current_setting('picp.allow_delete', true) = 'on' THEN
      RETURN OLD;
    END IF;
    RAISE EXCEPTION 'PICP certificate numbers can only be deleted from the PICP page (%).', OLD.cert_number;
  END IF;
  IF NEW.cert_number IS DISTINCT FROM OLD.cert_number OR NEW.badge IS DISTINCT FROM OLD.badge THEN
    RAISE EXCEPTION 'PICP certificate numbers cannot be changed (%).', OLD.cert_number;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS picp_certificates_lock_trg ON public.picp_certificates;
CREATE TRIGGER picp_certificates_lock_trg
  BEFORE UPDATE OR DELETE ON public.picp_certificates
  FOR EACH ROW EXECUTE FUNCTION public.picp_certificates_lock();

-- Used only by the server when a super admin deletes an approved registration
CREATE OR REPLACE FUNCTION public.picp_delete_certificate(p_badge text)
RETURNS text LANGUAGE plpgsql AS $$
DECLARE v text;
BEGIN
  PERFORM set_config('picp.allow_delete', 'on', true);
  DELETE FROM public.picp_certificates WHERE badge = p_badge RETURNING cert_number INTO v;
  PERFORM set_config('picp.allow_delete', 'off', true);
  RETURN v;
END $$;
REVOKE ALL ON FUNCTION public.picp_delete_certificate(text) FROM PUBLIC, anon, authenticated;

SELECT 'PICP delete ready' AS status;
