-- =============================================================================
--  NEXUS MAIL — SPEED UP (run ONCE in Supabase → SQL Editor). Safe to run again.
--
--  1) Fast-lookup indexes for the mail tables.
--  2) A new inbox shortcut "nx_mail_inbox_agg_v2" (last message + unread count
--     per conversation in ONE quick step). Your existing "nx_mail_inbox_agg"
--     is NOT changed — the website tries v2 first and falls back to it.
-- =============================================================================

-- 1) Indexes -------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS nx_mail_messages_thread_created_idx
  ON public.nx_mail_messages (thread_id, created_at DESC);

CREATE INDEX IF NOT EXISTS nx_mail_thread_members_badge_idx
  ON public.nx_mail_thread_members (member_badge);

CREATE INDEX IF NOT EXISTS nx_mail_thread_members_badge_lower_idx
  ON public.nx_mail_thread_members (lower(member_badge));

CREATE INDEX IF NOT EXISTS nx_mail_thread_members_thread_idx
  ON public.nx_mail_thread_members (thread_id);

CREATE INDEX IF NOT EXISTS nx_mail_thread_reads_thread_reader_idx
  ON public.nx_mail_thread_reads (thread_id, lower(reader_badge));

CREATE INDEX IF NOT EXISTS nx_mail_message_recipients_message_idx
  ON public.nx_mail_message_recipients (message_id);

-- 2) Inbox shortcut v2 ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.nx_mail_inbox_agg_v2(p_viewer text, p_thread_ids uuid[])
RETURNS TABLE (
  thread_id             uuid,
  last_body             text,
  last_sender_badge     text,
  last_created_at       timestamptz,
  last_image_url        text,
  last_image_urls       jsonb,
  last_attachment_count integer,
  unread_count          integer
)
LANGUAGE sql
STABLE
AS $$
  WITH ids AS (
    SELECT DISTINCT unnest(p_thread_ids) AS tid
  ),
  last_msg AS (
    SELECT DISTINCT ON (m.thread_id)
      m.thread_id,
      m.body,
      m.sender_badge,
      m.created_at,
      m.image_url::text AS image_url,
      to_jsonb(m.image_urls) AS image_urls,
      CASE WHEN json_typeof(to_json(m.attachments)) = 'array'
           THEN json_array_length(to_json(m.attachments)) ELSE 0 END AS att
    FROM public.nx_mail_messages m
    WHERE m.thread_id = ANY (p_thread_ids)
    ORDER BY m.thread_id, m.created_at DESC
  ),
  reads AS (
    SELECT r.thread_id, max(r.last_read_at) AS last_read
    FROM public.nx_mail_thread_reads r
    WHERE r.thread_id = ANY (p_thread_ids)
      AND lower(r.reader_badge) = lower(p_viewer)
    GROUP BY r.thread_id
  ),
  unread AS (
    SELECT m.thread_id, count(*)::integer AS n
    FROM public.nx_mail_messages m
    LEFT JOIN reads rd ON rd.thread_id = m.thread_id
    WHERE m.thread_id = ANY (p_thread_ids)
      AND lower(m.sender_badge) <> lower(p_viewer)
      AND m.created_at > coalesce(rd.last_read, 'epoch'::timestamptz)
    GROUP BY m.thread_id
  )
  SELECT i.tid, l.body, l.sender_badge, l.created_at, l.image_url, l.image_urls,
         coalesce(l.att, 0), coalesce(u.n, 0)
  FROM ids i
  LEFT JOIN last_msg l ON l.thread_id = i.tid
  LEFT JOIN unread   u ON u.thread_id = i.tid;
$$;

-- Quick check: should return one row per conversation you are in
-- SELECT * FROM public.nx_mail_inbox_agg_v2('eliasmakya@cib.gov',
--   (SELECT array_agg(thread_id) FROM public.nx_mail_thread_members WHERE member_badge = 'eliasmakya@cib.gov'));
