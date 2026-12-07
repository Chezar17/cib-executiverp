-- =============================================================================
--  NEXUS — MEDICOLEGAL ARCHIVE · PHOTO UPLOADS
--  Run ONCE in Supabase → SQL Editor → New query → paste everything → Run.
--  Safe to run again.
--
--  Makes a storage folder "autopsy-photos" for pictures uploaded from the
--  autopsy report editor. Pictures are shown on the report and its share
--  link, so the folder is readable by anyone who has a picture's link
--  (each link has a long random name, like the report share links).
--  Only your server (secret service key) can add pictures.
--
--  Without this, doctors can still add photos by pasting a picture link.
-- =============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('autopsy-photos', 'autopsy-photos', true, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO UPDATE
  SET public = true,
      file_size_limit = 5242880,
      allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp'];

-- Check
SELECT id, public, file_size_limit FROM storage.buckets WHERE id = 'autopsy-photos';
