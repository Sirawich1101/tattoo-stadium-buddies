-- ============================================================================
-- Tattoo Stadium Buddies — Non-Destructive Migration v2: Buddy Contact Cards
-- & Global Homepage Activity Feed
--
-- Safe to run on an active production Supabase database:
--   - Does NOT drop or recreate existing tables or data
--   - Existing rows default to message_type = 'chat' with NULL contact fields
--   - Backwards-compatible RPC defaults so cached clients keep working
-- ============================================================================

-- 1. Non-destructive column additions on public.messages
ALTER TABLE public.messages
  ADD COLUMN IF NOT EXISTS message_type text NOT NULL DEFAULT 'chat',
  ADD COLUMN IF NOT EXISTS contact_platform text NULL,
  ADD COLUMN IF NOT EXISTS contact_handle text NULL;

-- 2. Idempotent check constraints for Buddy Contact Card integrity & safety
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'messages_message_type_check'
      AND conrelid = 'public.messages'::regclass
  ) THEN
    ALTER TABLE public.messages
      ADD CONSTRAINT messages_message_type_check
      CHECK (message_type IN ('chat', 'buddy_card'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'messages_contact_platform_check'
      AND conrelid = 'public.messages'::regclass
  ) THEN
    ALTER TABLE public.messages
      ADD CONSTRAINT messages_contact_platform_check
      CHECK (contact_platform IS NULL OR contact_platform IN ('instagram', 'x', 'line'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'messages_contact_handle_check'
      AND conrelid = 'public.messages'::regclass
  ) THEN
    ALTER TABLE public.messages
      ADD CONSTRAINT messages_contact_handle_check
      CHECK (
        contact_handle IS NULL
        OR (
          char_length(contact_handle) <= 40
          AND contact_handle ~ '^[a-zA-Z0-9._-]{1,35}$'
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'messages_buddy_card_fields_check'
      AND conrelid = 'public.messages'::regclass
  ) THEN
    ALTER TABLE public.messages
      ADD CONSTRAINT messages_buddy_card_fields_check
      CHECK (
        (message_type = 'chat' AND contact_platform IS NULL AND contact_handle IS NULL)
        OR (message_type = 'buddy_card' AND contact_platform IS NOT NULL AND contact_handle IS NOT NULL)
      );
  END IF;
END;
$$;

-- 3. Partial indexes for fast Global Homepage Feed & Buddy Card filtering
CREATE INDEX IF NOT EXISTS idx_messages_global_visible_created_at
  ON public.messages (created_at DESC)
  WHERE is_hidden = false;

CREATE INDEX IF NOT EXISTS idx_messages_global_buddy_cards_created_at
  ON public.messages (created_at DESC)
  WHERE is_hidden = false AND message_type = 'buddy_card';

-- 4. Update BEFORE INSERT trigger to validate & sanitize Buddy Card fields
CREATE OR REPLACE FUNCTION public.validate_and_rate_limit_message()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_last_created_at timestamptz;
  v_recent_count integer;
  v_reply_nickname text;
  v_reply_content text;
  v_reply_zone text;
  v_reply_sub_block text;
  v_reply_hidden boolean;
BEGIN
  IF public.is_main_site_paused() THEN
    RAISE EXCEPTION 'SITE_PAUSED';
  END IF;

  NEW.created_at := now();
  NEW.edited_at := NULL;
  NEW.deleted_by_author := false;
  NEW.report_count := 0;
  NEW.is_hidden := false;

  -- Validate message_type & buddy card contact metadata
  NEW.message_type := COALESCE(NULLIF(lower(btrim(COALESCE(NEW.message_type, ''))), ''), 'chat');
  IF NEW.message_type NOT IN ('chat', 'buddy_card') THEN
    RAISE EXCEPTION 'INVALID_MESSAGE_TYPE';
  END IF;

  IF NEW.message_type = 'buddy_card' THEN
    NEW.contact_platform := lower(btrim(COALESCE(NEW.contact_platform, '')));
    IF NEW.contact_platform NOT IN ('instagram', 'x', 'line') THEN
      RAISE EXCEPTION 'INVALID_CONTACT_PLATFORM';
    END IF;

    -- Automatically strip whitespace and leading '@'
    NEW.contact_handle := regexp_replace(btrim(COALESCE(NEW.contact_handle, '')), '^@+', '');
    IF NEW.contact_handle !~ '^[a-zA-Z0-9._-]{1,35}$'
       OR public.has_blocked_content(NEW.contact_handle) THEN
      RAISE EXCEPTION 'INVALID_CONTACT_HANDLE';
    END IF;
  ELSE
    NEW.contact_platform := NULL;
    NEW.contact_handle := NULL;
  END IF;

  IF NEW.zone_id IS NULL
     OR NEW.zone_id NOT IN ('A1', 'A2', 'B', 'E1', 'E2', 'E3', 'N1', 'N2', 'W1', 'W2', 'W3') THEN
    RAISE EXCEPTION 'INVALID_ZONE';
  END IF;

  NEW.client_id := btrim(COALESCE(NEW.client_id, ''));
  IF NEW.client_id !~ '^[A-Za-z0-9_-]{8,64}$' THEN
    RAISE EXCEPTION 'INVALID_CLIENT_ID';
  END IF;

  NEW.sub_block := NULLIF(upper(btrim(COALESCE(NEW.sub_block, ''))), '');
  IF NEW.sub_block IS NOT NULL THEN
    IF NEW.sub_block !~ '^[A-Z0-9]{1,4}$' THEN
      RAISE EXCEPTION 'INVALID_SUB_BLOCK';
    END IF;

    IF NEW.zone_id IN ('A1', 'A2', 'B') THEN
      IF NEW.sub_block <> NEW.zone_id THEN
        RAISE EXCEPTION 'INVALID_SUB_BLOCK';
      END IF;
    ELSE
      IF NOT (
        NEW.sub_block = NEW.zone_id
        OR NEW.sub_block ~ ('^' || NEW.zone_id || '[A-Z0-9]{1,2}$')
        OR (NEW.zone_id = 'W1' AND NEW.sub_block IN ('WFG', 'WMN'))
      ) THEN
        RAISE EXCEPTION 'INVALID_SUB_BLOCK';
      END IF;
    END IF;
  END IF;

  IF NEW.reply_to_id IS NOT NULL THEN
    SELECT m.nickname, m.content, m.zone_id, m.sub_block, m.is_hidden
    INTO v_reply_nickname, v_reply_content, v_reply_zone, v_reply_sub_block, v_reply_hidden
    FROM public.messages m
    WHERE m.id = NEW.reply_to_id;

    IF NOT FOUND OR v_reply_hidden THEN
      RAISE EXCEPTION 'INVALID_REPLY_TARGET';
    END IF;

    IF v_reply_zone <> NEW.zone_id THEN
      RAISE EXCEPTION 'INVALID_REPLY_TARGET';
    END IF;

    IF NEW.zone_id NOT IN ('A1', 'A2', 'B')
       AND v_reply_sub_block IS DISTINCT FROM NEW.sub_block THEN
      RAISE EXCEPTION 'INVALID_REPLY_TARGET';
    END IF;

    NEW.reply_to_nickname := v_reply_nickname;
    NEW.reply_to_preview := left(btrim(regexp_replace(v_reply_content, E'[\r\n\t]+', ' ', 'g')), 80);
  ELSE
    NEW.reply_to_nickname := NULL;
    NEW.reply_to_preview := NULL;
  END IF;

  NEW.nickname := btrim(COALESCE(NEW.nickname, ''));
  NEW.content := btrim(COALESCE(NEW.content, ''));

  IF char_length(NEW.nickname) < 1 OR char_length(NEW.nickname) > 20 THEN
    RAISE EXCEPTION 'INVALID_NICKNAME';
  END IF;

  IF NEW.message_type = 'buddy_card' THEN
    IF char_length(NEW.content) < 1 OR char_length(NEW.content) > 200 THEN
      RAISE EXCEPTION 'INVALID_CONTENT';
    END IF;
  ELSE
    IF char_length(NEW.content) < 1 OR char_length(NEW.content) > 300 THEN
      RAISE EXCEPTION 'INVALID_CONTENT';
    END IF;
  END IF;

  IF public.has_blocked_content(NEW.content) OR public.has_blocked_content(NEW.nickname) THEN
    RAISE EXCEPTION 'BLOCKED_CONTENT';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('msg_rate:' || NEW.client_id));

  SELECT m.created_at
  INTO v_last_created_at
  FROM public.messages m
  WHERE m.client_id = NEW.client_id
  ORDER BY m.created_at DESC
  LIMIT 1;

  IF v_last_created_at IS NOT NULL
     AND v_last_created_at > now() - interval '3.5 seconds' THEN
    RAISE EXCEPTION 'RATE_LIMIT_COOLDOWN';
  END IF;

  SELECT COUNT(*)
  INTO v_recent_count
  FROM public.messages m
  WHERE m.client_id = NEW.client_id
    AND m.created_at > now() - interval '2 minutes';

  IF v_recent_count >= 12 THEN
    RAISE EXCEPTION 'RATE_LIMIT_BURST';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.messages m
    WHERE m.client_id = NEW.client_id
      AND m.created_at > now() - interval '60 seconds'
      AND m.is_hidden = false
      AND lower(btrim(m.content)) = lower(NEW.content)
      AND m.message_type = NEW.message_type
      AND m.contact_platform IS NOT DISTINCT FROM NEW.contact_platform
      AND m.contact_handle IS NOT DISTINCT FROM NEW.contact_handle
  ) THEN
    RAISE EXCEPTION 'DUPLICATE_MESSAGE';
  END IF;

  RETURN NEW;
END;
$$;

-- 5. Update send_chat_message RPC (backwards-compatible optional Buddy Card args)
DROP FUNCTION IF EXISTS public.send_chat_message(text, text, text, text, text, text, uuid, text);

CREATE OR REPLACE FUNCTION public.send_chat_message(
  p_zone_id text,
  p_sub_block text,
  p_client_id text,
  p_nickname text,
  p_avatar_color text,
  p_content text,
  p_reply_to_id uuid DEFAULT NULL,
  p_author_secret text DEFAULT NULL,
  p_message_type text DEFAULT 'chat',
  p_contact_platform text DEFAULT NULL,
  p_contact_handle text DEFAULT NULL
)
RETURNS public.messages
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_row public.messages;
  v_secret text;
BEGIN
  INSERT INTO public.messages (
    zone_id,
    sub_block,
    client_id,
    nickname,
    avatar_color,
    content,
    reply_to_id,
    message_type,
    contact_platform,
    contact_handle
  )
  VALUES (
    p_zone_id,
    p_sub_block,
    p_client_id,
    p_nickname,
    COALESCE(NULLIF(btrim(COALESCE(p_avatar_color, '')), ''), '#FCD36A'),
    p_content,
    p_reply_to_id,
    COALESCE(NULLIF(lower(btrim(COALESCE(p_message_type, ''))), ''), 'chat'),
    p_contact_platform,
    p_contact_handle
  )
  RETURNING * INTO v_row;

  v_secret := btrim(COALESCE(p_author_secret, ''));
  IF char_length(v_secret) >= 16 THEN
    INSERT INTO public.message_edit_tokens (message_id, token_hash)
    VALUES (v_row.id, encode(digest(v_secret, 'sha256'), 'hex'));
  END IF;

  RETURN v_row;
END;
$$;

REVOKE ALL ON FUNCTION public.send_chat_message(text, text, text, text, text, text, uuid, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.send_chat_message(text, text, text, text, text, text, uuid, text, text, text, text) TO anon, authenticated;

-- 6. Update Admin RPCs so /admin displays message_type, contact_platform & contact_handle
DROP FUNCTION IF EXISTS public.admin_list_messages(text, boolean, text, integer);

CREATE OR REPLACE FUNCTION public.admin_list_messages(
  p_passcode text,
  p_only_reported boolean DEFAULT true,
  p_zone_id text DEFAULT NULL,
  p_limit integer DEFAULT 120
)
RETURNS TABLE (
  id uuid,
  zone_id text,
  sub_block text,
  client_id text,
  nickname text,
  avatar_color text,
  content text,
  message_type text,
  contact_platform text,
  contact_handle text,
  report_count integer,
  is_hidden boolean,
  created_at timestamptz,
  report_reasons text[]
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  PERFORM public.private_verify_admin(p_passcode);

  RETURN QUERY
  SELECT
    m.id,
    m.zone_id,
    m.sub_block,
    m.client_id,
    m.nickname,
    m.avatar_color,
    m.content,
    m.message_type,
    m.contact_platform,
    m.contact_handle,
    m.report_count,
    m.is_hidden,
    m.created_at,
    COALESCE(
      (SELECT array_agg(r.reason ORDER BY r.created_at DESC)
       FROM public.message_reports r
       WHERE r.message_id = m.id),
      ARRAY[]::text[]
    ) AS report_reasons
  FROM public.messages m
  WHERE
    (NOT COALESCE(p_only_reported, true) OR m.report_count > 0)
    AND (p_zone_id IS NULL OR m.zone_id = p_zone_id)
  ORDER BY
    CASE WHEN COALESCE(p_only_reported, true) THEN m.report_count ELSE 0 END DESC,
    m.created_at DESC
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 120), 1), 300);
END;
$$;

DROP FUNCTION IF EXISTS public.admin_list_account_messages(text, text, text, integer);

CREATE OR REPLACE FUNCTION public.admin_list_account_messages(
  p_passcode text,
  p_client_id text,
  p_zone_id text DEFAULT NULL,
  p_limit integer DEFAULT 200
)
RETURNS TABLE (
  id uuid,
  zone_id text,
  sub_block text,
  client_id text,
  nickname text,
  avatar_color text,
  content text,
  message_type text,
  contact_platform text,
  contact_handle text,
  reply_to_id uuid,
  reply_to_nickname text,
  reply_to_preview text,
  edited_at timestamptz,
  deleted_by_author boolean,
  report_count integer,
  is_hidden boolean,
  created_at timestamptz,
  report_reasons text[]
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_client_id text;
  v_zone text;
BEGIN
  PERFORM public.private_verify_admin(p_passcode);

  v_client_id := btrim(COALESCE(p_client_id, ''));
  IF v_client_id = '' THEN
    RETURN;
  END IF;

  v_zone := NULLIF(upper(btrim(COALESCE(p_zone_id, ''))), '');

  RETURN QUERY
  SELECT
    m.id,
    m.zone_id,
    m.sub_block,
    m.client_id,
    m.nickname,
    m.avatar_color,
    m.content,
    m.message_type,
    m.contact_platform,
    m.contact_handle,
    m.reply_to_id,
    m.reply_to_nickname,
    m.reply_to_preview,
    m.edited_at,
    m.deleted_by_author,
    m.report_count,
    m.is_hidden,
    m.created_at,
    COALESCE(
      (SELECT array_agg(r.reason ORDER BY r.created_at DESC)
       FROM public.message_reports r
       WHERE r.message_id = m.id),
      ARRAY[]::text[]
    ) AS report_reasons
  FROM public.messages m
  WHERE m.client_id = v_client_id
    AND (v_zone IS NULL OR m.zone_id = v_zone)
  ORDER BY m.created_at DESC
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 200), 1), 500);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_list_messages(text, boolean, text, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_list_messages(text, boolean, text, integer) TO anon, authenticated;

REVOKE ALL ON FUNCTION public.admin_list_account_messages(text, text, text, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_list_account_messages(text, text, text, integer) TO anon, authenticated;

-- 7. Ensure existing RLS table privileges cover the newly added columns
GRANT SELECT, INSERT ON TABLE public.messages TO anon, authenticated;
