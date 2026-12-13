-- ============================================================================
-- กาลครั้ง 6 TATTOO STADIUM - Concert Buddy Finder (Fan-made Web App)
-- Hardened Supabase PostgreSQL Schema, RLS, Anti-Spam/Rate-Limit Triggers,
-- Bcrypt + Lockout Admin RPCs, Scalable Zone Counts RPC, Realtime & Expiry
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

-- ----------------------------------------------------------------------------
-- 1. TABLES & LOCKOUT SEQUENCES
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  zone_id text NOT NULL CHECK (
    zone_id IN ('A1', 'A2', 'B', 'E1', 'E2', 'E3', 'N1', 'N2', 'W1', 'W2', 'W3')
  ),
  sub_block text NULL CHECK (
    sub_block IS NULL OR sub_block ~ '^[A-Z0-9]{1,4}$'
  ),
  client_id text NOT NULL CHECK (
    client_id ~ '^[A-Za-z0-9_-]{8,64}$'
  ),
  nickname text NOT NULL CHECK (
    char_length(btrim(nickname)) BETWEEN 1 AND 20
  ),
  avatar_color text NOT NULL DEFAULT '#FCD36A' CHECK (
    avatar_color ~ '^#[0-9A-Fa-f]{6}$'
  ),
  content text NOT NULL CHECK (
    char_length(btrim(content)) BETWEEN 1 AND 300
    -- Lightweight table-level fallback; full link/phone/bank check runs first in BEFORE INSERT trigger
    AND content !~* '(https?://|ftp://|www\.)'
  ),
  reply_to_id uuid NULL REFERENCES public.messages(id) ON DELETE SET NULL,
  reply_to_nickname text NULL CHECK (
    reply_to_nickname IS NULL OR char_length(reply_to_nickname) <= 20
  ),
  reply_to_preview text NULL CHECK (
    reply_to_preview IS NULL OR char_length(reply_to_preview) <= 100
  ),
  report_count integer NOT NULL DEFAULT 0 CHECK (report_count >= 0),
  is_hidden boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.message_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id uuid NOT NULL REFERENCES public.messages(id) ON DELETE CASCADE,
  reporter_client_id text NOT NULL CHECK (
    reporter_client_id ~ '^[A-Za-z0-9_-]{8,64}$'
  ),
  reason text NOT NULL DEFAULT 'ไม่เหมาะสม' CHECK (
    char_length(btrim(reason)) BETWEEN 1 AND 120
  ),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT message_reports_unique_reporter UNIQUE (message_id, reporter_client_id)
);

-- Private settings table for server-side Admin RPC passcode verification (bcrypt hashed)
-- IMPORTANT: After running this schema, set your own strong admin passcode via:
--   INSERT INTO public.app_settings (key, value)
--   VALUES ('admin_passcode', crypt('YOUR_STRONG_PASSCODE', gen_salt('bf', 10)))
--   ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value;
CREATE TABLE IF NOT EXISTS public.app_settings (
  key text PRIMARY KEY,
  value text NOT NULL
);

DO $$
BEGIN
  PERFORM set_config('search_path', 'public, extensions', true);
  INSERT INTO public.app_settings (key, value)
  VALUES ('admin_passcode', crypt('CHANGE_ME_STRONG_PASSCODE', gen_salt('bf', 10)))
  ON CONFLICT (key) DO NOTHING;
END;
$$;

-- Brute-force lockout state for admin authentication (5 failed attempts / 5 minutes)
-- Sequences are non-transactional in PostgreSQL so failed-attempt counts persist even
-- when RAISE EXCEPTION aborts the PostgREST RPC transaction.
CREATE TABLE IF NOT EXISTS public.admin_auth_attempts (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  attempted_at timestamptz NOT NULL DEFAULT now()
);

CREATE SEQUENCE IF NOT EXISTS public.admin_auth_window_start_seq START WITH 1 MINVALUE 1;
CREATE SEQUENCE IF NOT EXISTS public.admin_auth_fail_count_seq START WITH 1 MINVALUE 1;

-- ----------------------------------------------------------------------------
-- 2. INDEXES
-- ----------------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_messages_zone_created_at
  ON public.messages (zone_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_messages_visible_zone_created_at
  ON public.messages (zone_id, created_at DESC)
  WHERE is_hidden = false;

-- Composite partial index for separated Major Zone (sub_block IS NULL) & Sub-block room pagination + counts
CREATE INDEX IF NOT EXISTS idx_messages_visible_zone_block_created_at
  ON public.messages (zone_id, sub_block, created_at DESC)
  WHERE is_hidden = false;

-- Covering partial index for fast Index-Only Scan in get_zone_message_counts()
CREATE INDEX IF NOT EXISTS idx_messages_visible_zone
  ON public.messages (zone_id)
  WHERE is_hidden = false;

-- Per-client rate limit & duplicate message checks
CREATE INDEX IF NOT EXISTS idx_messages_client_created_at
  ON public.messages (client_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_messages_reported
  ON public.messages (report_count DESC, created_at DESC)
  WHERE report_count > 0;

CREATE INDEX IF NOT EXISTS idx_messages_reply_to_id
  ON public.messages (reply_to_id)
  WHERE reply_to_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_message_reports_message_id
  ON public.message_reports (message_id);

-- Per-reporter rate limit check (10 reports / 5 min)
CREATE INDEX IF NOT EXISTS idx_message_reports_reporter_created_at
  ON public.message_reports (reporter_client_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_admin_auth_attempts_at
  ON public.admin_auth_attempts (attempted_at DESC);

-- ----------------------------------------------------------------------------
-- 3. SHARED CONTENT VALIDATOR (Links, Defanged/Fullwidth URLs, Phones & Banks)
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.has_blocked_content(p_text text)
RETURNS boolean
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public, extensions
AS $fn$
DECLARE
  v_norm text;
  v_tight text;
  v_digits text;
BEGIN
  IF p_text IS NULL OR btrim(p_text) = '' THEN
    RETURN false;
  END IF;

  -- 1. Strip zero-width & invisible formatting characters (preserve Thai combining marks)
  v_norm := regexp_replace(
    p_text,
    E'[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF\u00AD\u034F]',
    '',
    'g'
  );

  -- 2. Convert Fullwidth ASCII (U+FF01..U+FF5E), fullwidth space, unicode dots & slashes
  --    (102-char 1:1 map; intentionally avoids NFKC so Thai 'ำ' stays intact)
  v_norm := translate(
    v_norm,
    $fw$！＂＃＄％＆＇（）＊＋，－．／０１２３４５６７８９：；＜＝＞？＠ＡＢＣＤＥＦＧＨＩＪＫＬＭＮＯＰＱＲＳＴＵＶＷＸＹＺ［＼］＾＿｀ａｂｃｄｅｆｇｈｉｊｋｌｍｎｏｐｑｒｓｔｕｖｗｘｙｚ｛｜｝～　。｡․‧・∕⁄$fw$,
    $asc$!"#$%&'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\]^_`abcdefghijklmnopqrstuvwxyz{|}~ .....//$asc$
  );

  v_norm := lower(v_norm);

  -- 3. Normalize defanged dots: [.], (.), {.}, [dot], (dot), {dot}
  v_norm := regexp_replace(
    v_norm,
    '\s*(?:\[\s*(?:\.|dot)\s*\]|\(\s*(?:\.|dot)\s*\)|\{\s*(?:\.|dot)\s*\})\s*',
    '.',
    'g'
  );

  -- 4. Collapse whitespace around '.', '/', ':' to catch spaced domains like "bit . ly / abc"
  v_tight := regexp_replace(v_norm, '\s*([./:])\s*', '\1', 'g');

  -- 5. Protocols & www (including spaced-out "h t t p s : / /" and "w w w .")
  IF v_norm ~ '(?:h\s*t\s*t\s*p\s*s?|f\s*t\s*p)\s*:\s*/\s*/'
     OR v_norm ~ '(?:^|[^a-z0-9])w\s*w\s*w\s*\.'
     OR v_tight ~ '(?:https?://|ftp://|(?:^|[^a-z0-9])www\.)' THEN
    RETURN true;
  END IF;

  -- 6. Known URL shorteners, chat invite links & shopping links (even after Thai text)
  IF v_tight ~ '(?:^|[^a-z0-9-])(?:bit\.ly|tinyurl\.com|t\.co|t\.me|line\.me|lin\.ee|fb\.me|youtu\.be|goo\.gl|shorturl\.at|rebrand\.ly|linktr\.ee|cutt\.ly|is\.gd|rb\.gy|discord\.gg|wa\.me|s\.shopee|shope\.ee|s\.lazada|lazada\.co|tiny\.cc|ow\.ly|lnkd\.in|buff\.ly|t\.ly|short\.gy|vt\.tiktok|vm\.tiktok|tiktok\.com|instagram\.com|facebook\.com|fb\.com|x\.com|twitter\.com|youtube\.com)(?:$|[^a-z0-9-])' THEN
    RETURN true;
  END IF;

  -- 7. Strict web TLDs (catches bare, Thai-prefixed & defanged domains like "คลิกufa88.com", "สมัครslot888.betเลย")
  --    Allows plain handles like "IG: @user.name", "IG: @pleng.k", "LINE ID: bob.99", "18.30 น."
  IF v_tight ~ '(?:^|[^a-z0-9-])(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:com|net|org|xyz|bet|vip|club|online|site|app|info|biz|click|live|shop|store|link|asia|top|win|fun|pro|casino|game|games|slot|slots|co\.th|in\.th|or\.th|ac\.th|go\.th|com\.th)(?:$|[^a-z0-9])' THEN
    RETURN true;
  END IF;

  -- 8. Ambiguous 2-letter TLDs (me, co, in, tv, th, etc.) blocked only with /path or subdomain
  --    so handles like "IG: pleng.me", "LINE ID: fon.co", "LINE ID: beam.in" remain allowed
  IF v_tight ~ '(?:^|[^a-z0-9-])(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:me|co|in|tv|cc|io|ly|gg|ee|gl|be|to|ws|us|uk|sg|la|vn|at|th)/[a-z0-9_%~#?&=.-]+'
     OR v_tight ~ '(?:^|[^a-z0-9-])[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.(?:me|co|in|tv|cc|io|ly|gg|ee|gl|be|to|ws|us|uk|sg|la|vn|at|th)(?:$|[^a-z0-9])' THEN
    RETURN true;
  END IF;

  -- 9. Bare IPv4 host/URL spam
  IF v_tight ~ '(?:^|[^0-9.])(?:25[0-5]|2[0-4][0-9]|1?[0-9]{1,2})(?:\.(?:25[0-5]|2[0-4][0-9]|1?[0-9]{1,2})){3}(?:[:/]|$|[^0-9.])' THEN
    RETURN true;
  END IF;

  -- 10. Thai phone numbers, bank accounts & PromptPay IDs (including Thai numerals ๐-๙)
  v_digits := translate(v_norm, '๐๑๒๓๔๕๖๗๘๙', '0123456789');

  -- Thai mobile: 06x/08x/09x or +66 6/8/9 (with optional spaces or hyphens)
  IF v_digits ~ '(?:^|[^0-9a-z_])(?:\+?66[[:space:]-]?[689]|0[689])(?:[[:space:]-]?[0-9]){8}(?:$|[^0-9a-z_])' THEN
    RETURN true;
  END IF;

  -- Thai dashed bank accounts (123-4-56789-0 / 123-45-67890-1 / 123-456-7890)
  -- or dashed 13-digit PromptPay National ID (1-2345-67890-12-3)
  IF v_digits ~ '(?:^|[^0-9])[0-9]{3}-[0-9]{1,2}-[0-9]{4,5}-[0-9](?:$|[^0-9])'
     OR v_digits ~ '(?:^|[^0-9])[0-9]{3}-[0-9]{3}-[0-9]{4}(?:$|[^0-9])'
     OR v_digits ~ '(?:^|[^0-9])[0-9]-[0-9]{4}-[0-9]{5}-[0-9]{2}-[0-9](?:$|[^0-9])' THEN
    RETURN true;
  END IF;

  -- Continuous 10-13 digit bank account / PromptPay / phone numbers
  IF v_digits ~ '(?:^|[^0-9a-z_])[0-9]{10,13}(?:$|[^0-9a-z_])' THEN
    RETURN true;
  END IF;

  -- Spaced/dashed 10-13 digits following Thai bank or PromptPay keywords
  IF v_digits ~ '(?:พร้อมเพย์|promptpay|เลขบัญชี|บัญชี|kbank|scb|ktb|bbl|ttb|กสิกร|ไทยพาณิชย์|กรุงไทย|กรุงเทพ|กรุงศรี|ออมสิน|ทรูมันนี่|truemoney)[^\r\n]{0,20}[0-9](?:[[:space:]-]?[0-9]){9,12}' THEN
    RETURN true;
  END IF;

  RETURN false;
END;
$fn$;

-- ----------------------------------------------------------------------------
-- 4. MESSAGE & REPORT TRIGGERS (Rate Limit, Anti-Spam, Anti-Abuse, Auto-Hide)
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.validate_and_rate_limit_message()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_last_created_at timestamptz;
  v_recent_count integer;
BEGIN
  -- 1. Hard post-expiry write cutoff (Dec 20, 2026 23:59 ICT)
  IF now() >= timestamptz '2026-12-20 23:59:00+07' THEN
    RAISE EXCEPTION 'CHAT_EXPIRED';
  END IF;

  -- 2. Force server-authoritative metadata (prevents forged future timestamps/flags)
  NEW.created_at := now();
  NEW.report_count := 0;
  NEW.is_hidden := false;

  -- 3. Validate zone_id before sub_block prefix matching
  IF NEW.zone_id IS NULL
     OR NEW.zone_id NOT IN ('A1', 'A2', 'B', 'E1', 'E2', 'E3', 'N1', 'N2', 'W1', 'W2', 'W3') THEN
    RAISE EXCEPTION 'INVALID_ZONE';
  END IF;

  -- 4. Validate client_id format
  NEW.client_id := btrim(COALESCE(NEW.client_id, ''));
  IF NEW.client_id !~ '^[A-Za-z0-9_-]{8,64}$' THEN
    RAISE EXCEPTION 'INVALID_CLIENT_ID';
  END IF;

  -- 5. Validate sub_block (NULL or 1-4 uppercase alnum matching zone_id; WFG/WMN allowed in W1)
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

  -- 6. Validate nickname & content (block links/phones/banks on BOTH fields)
  NEW.nickname := btrim(COALESCE(NEW.nickname, ''));
  NEW.content := btrim(COALESCE(NEW.content, ''));

  IF char_length(NEW.nickname) < 1 OR char_length(NEW.nickname) > 20 THEN
    RAISE EXCEPTION 'INVALID_NICKNAME';
  END IF;

  IF char_length(NEW.content) < 1 OR char_length(NEW.content) > 300 THEN
    RAISE EXCEPTION 'INVALID_CONTENT';
  END IF;

  IF public.has_blocked_content(NEW.content) OR public.has_blocked_content(NEW.nickname) THEN
    RAISE EXCEPTION 'BLOCKED_CONTENT';
  END IF;

  -- 7. Serialize per-client writes to prevent concurrent flood bypasses
  PERFORM pg_advisory_xact_lock(hashtext('msg_rate:' || NEW.client_id));

  -- 8. Cooldown guard: minimum 3.5 seconds between messages per client_id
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

  -- 9. Burst guard: maximum 12 messages per 2 minutes per client_id
  SELECT COUNT(*)
  INTO v_recent_count
  FROM public.messages m
  WHERE m.client_id = NEW.client_id
    AND m.created_at > now() - interval '2 minutes';

  IF v_recent_count >= 12 THEN
    RAISE EXCEPTION 'RATE_LIMIT_BURST';
  END IF;

  -- 10. Duplicate guard: reject identical text within 60 seconds from the same client_id
  IF EXISTS (
    SELECT 1
    FROM public.messages m
    WHERE m.client_id = NEW.client_id
      AND m.created_at > now() - interval '60 seconds'
      AND lower(btrim(m.content)) = lower(NEW.content)
  ) THEN
    RAISE EXCEPTION 'DUPLICATE_MESSAGE';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_and_rate_limit_message ON public.messages;
CREATE TRIGGER trg_validate_and_rate_limit_message
  BEFORE INSERT ON public.messages
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_and_rate_limit_message();

CREATE OR REPLACE FUNCTION public.validate_and_rate_limit_report()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_msg_client_id text;
  v_msg_hidden boolean;
  v_recent_reports integer;
BEGIN
  IF now() >= timestamptz '2026-12-20 23:59:00+07' THEN
    RAISE EXCEPTION 'CHAT_EXPIRED';
  END IF;

  NEW.created_at := now();
  NEW.reporter_client_id := btrim(COALESCE(NEW.reporter_client_id, ''));
  IF NEW.reporter_client_id !~ '^[A-Za-z0-9_-]{8,64}$' THEN
    RAISE EXCEPTION 'INVALID_CLIENT_ID';
  END IF;

  NEW.reason := COALESCE(NULLIF(btrim(COALESCE(NEW.reason, '')), ''), 'ไม่เหมาะสม');

  -- Serialize per-reporter inserts to enforce report burst cap cleanly
  PERFORM pg_advisory_xact_lock(hashtext('report_rate:' || NEW.reporter_client_id));

  SELECT m.client_id, m.is_hidden
  INTO v_msg_client_id, v_msg_hidden
  FROM public.messages m
  WHERE m.id = NEW.message_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'MESSAGE_NOT_FOUND';
  END IF;

  IF v_msg_client_id = NEW.reporter_client_id THEN
    RAISE EXCEPTION 'SELF_REPORT';
  END IF;

  IF v_msg_hidden THEN
    RAISE EXCEPTION 'ALREADY_HIDDEN';
  END IF;

  -- Cap at 10 reports per 5 minutes per reporter_client_id
  SELECT COUNT(*)
  INTO v_recent_reports
  FROM public.message_reports r
  WHERE r.reporter_client_id = NEW.reporter_client_id
    AND r.created_at > now() - interval '5 minutes';

  IF v_recent_reports >= 10 THEN
    RAISE EXCEPTION 'RATE_LIMIT_REPORT';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_and_rate_limit_report ON public.message_reports;
CREATE TRIGGER trg_validate_and_rate_limit_report
  BEFORE INSERT ON public.message_reports
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_and_rate_limit_report();

-- Auto-hide trigger (hide message automatically when unique reports >= 3)
CREATE OR REPLACE FUNCTION public.handle_new_message_report()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_unique_reports integer;
BEGIN
  -- Serialize concurrent report updates for the same message
  PERFORM pg_advisory_xact_lock(hashtext('msg_report_cnt:' || NEW.message_id::text));

  SELECT COUNT(*)
  INTO v_unique_reports
  FROM public.message_reports
  WHERE message_id = NEW.message_id;

  UPDATE public.messages
  SET
    report_count = v_unique_reports,
    is_hidden = CASE WHEN v_unique_reports >= 3 THEN true ELSE is_hidden END
  WHERE id = NEW.message_id;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_auto_hide_reported_message ON public.message_reports;
CREATE TRIGGER trg_auto_hide_reported_message
  AFTER INSERT ON public.message_reports
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_message_report();

-- ----------------------------------------------------------------------------
-- 5. ROW LEVEL SECURITY (RLS) POLICIES
-- ----------------------------------------------------------------------------

ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.message_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_auth_attempts ENABLE ROW LEVEL SECURITY;

-- Messages: public can read visible messages strictly before expiry cutoff
DROP POLICY IF EXISTS "Public can read visible messages" ON public.messages;
CREATE POLICY "Public can read visible messages"
  ON public.messages
  FOR SELECT
  TO anon, authenticated
  USING (
    is_hidden = false
    AND now() < timestamptz '2026-12-20 23:59:00+07'
  );

-- Messages: public can insert visible messages before expiry cutoff
DROP POLICY IF EXISTS "Public can insert messages" ON public.messages;
CREATE POLICY "Public can insert messages"
  ON public.messages
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    is_hidden = false
    AND report_count = 0
    AND now() < timestamptz '2026-12-20 23:59:00+07'
  );

-- Message Reports: public can submit reports before expiry cutoff
DROP POLICY IF EXISTS "Public can submit message reports" ON public.message_reports;
CREATE POLICY "Public can submit message reports"
  ON public.message_reports
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    now() < timestamptz '2026-12-20 23:59:00+07'
  );

-- Note: No public policies on app_settings or admin_auth_attempts, and no public
-- SELECT/UPDATE/DELETE policies on message_reports. All admin actions go exclusively
-- through passcode-verified SECURITY DEFINER RPCs below.

-- ----------------------------------------------------------------------------
-- 6. SCALABLE PUBLIC RPCs (Zone Overview & Per-Room Message Counts)
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.get_zone_message_counts()
RETURNS TABLE (
  zone_id text,
  message_count bigint
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public, extensions
AS $$
  SELECT
    m.zone_id,
    COUNT(*)::bigint AS message_count
  FROM public.messages m
  WHERE m.is_hidden = false
    AND now() < timestamptz '2026-12-20 23:59:00+07'
  GROUP BY m.zone_id;
$$;

-- Exact visible message counts per room inside a zone:
-- sub_block IS NULL = Major Zone room (e.g. W2), non-null = Sub-block room (e.g. W2J)
CREATE OR REPLACE FUNCTION public.get_zone_room_counts(p_zone_id text)
RETURNS TABLE (
  sub_block text,
  message_count bigint
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public, extensions
AS $$
  SELECT
    m.sub_block,
    COUNT(*)::bigint AS message_count
  FROM public.messages m
  WHERE m.zone_id = upper(btrim(COALESCE(p_zone_id, '')))
    AND m.is_hidden = false
    AND now() < timestamptz '2026-12-20 23:59:00+07'
  GROUP BY m.sub_block;
$$;

-- ----------------------------------------------------------------------------
-- 7. ADMIN AUTH VERIFIER & MODERATION RPCs (Used by /admin)
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.private_verify_admin(p_passcode text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_expected text;
  v_valid boolean := false;
  v_now_epoch bigint;
  v_win_start bigint;
  v_win_called boolean;
  v_seq_fails bigint;
  v_cnt_called boolean;
  v_table_fails integer := 0;
  v_recent_fails bigint := 0;
BEGIN
  -- Serialize admin auth checks so concurrent bursts cannot slip past lockout
  PERFORM pg_advisory_xact_lock(hashtext('tattoo_admin_auth_lock'));

  v_now_epoch := floor(extract(epoch from now()))::bigint;

  SELECT last_value, is_called
  INTO v_win_start, v_win_called
  FROM public.admin_auth_window_start_seq;

  SELECT last_value, is_called
  INTO v_seq_fails, v_cnt_called
  FROM public.admin_auth_fail_count_seq;

  IF NOT v_win_called OR NOT v_cnt_called OR (v_now_epoch - v_win_start) >= 300 THEN
    v_seq_fails := 0;
  END IF;

  SELECT COUNT(*)
  INTO v_table_fails
  FROM public.admin_auth_attempts
  WHERE attempted_at > now() - interval '5 minutes';

  v_recent_fails := GREATEST(v_table_fails::bigint, v_seq_fails);

  IF v_recent_fails >= 5 THEN
    PERFORM pg_sleep(0.35);
    RAISE EXCEPTION 'Too many failed attempts';
  END IF;

  SELECT value INTO v_expected
  FROM public.app_settings
  WHERE key = 'admin_passcode';

  IF v_expected IS NOT NULL
     AND p_passcode IS NOT NULL
     AND char_length(p_passcode) BETWEEN 1 AND 128 THEN
    IF v_expected LIKE '$2%' THEN
      v_valid := (crypt(p_passcode, v_expected) = v_expected);
    ELSE
      -- Plaintext fallback during migration from older schema (constant-time SHA-256 compare)
      v_valid := (digest(p_passcode, 'sha256') = digest(v_expected, 'sha256'));
    END IF;
  END IF;

  IF NOT v_valid THEN
    -- Update non-transactional lockout sequences (survives transaction rollback on RAISE)
    IF NOT v_win_called OR (v_now_epoch - v_win_start) >= 300 THEN
      PERFORM setval('public.admin_auth_window_start_seq', v_now_epoch, true);
      PERFORM setval('public.admin_auth_fail_count_seq', 1, true);
    ELSE
      PERFORM nextval('public.admin_auth_fail_count_seq');
    END IF;

    INSERT INTO public.admin_auth_attempts DEFAULT VALUES;
    PERFORM pg_sleep(0.35);
    RAISE EXCEPTION 'Unauthorized admin passcode';
  END IF;

  -- Successful auth: clear prior failed-attempt counters
  DELETE FROM public.admin_auth_attempts WHERE true;
  PERFORM setval('public.admin_auth_window_start_seq', 1, false);
  PERFORM setval('public.admin_auth_fail_count_seq', 1, false);
END;
$$;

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

CREATE OR REPLACE FUNCTION public.admin_set_message_hidden(
  p_passcode text,
  p_message_id uuid,
  p_is_hidden boolean
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  PERFORM public.private_verify_admin(p_passcode);

  IF p_is_hidden IS NULL THEN
    RAISE EXCEPTION 'INVALID_HIDDEN_FLAG';
  END IF;

  UPDATE public.messages
  SET is_hidden = p_is_hidden
  WHERE id = p_message_id;
END;
$$;

-- ----------------------------------------------------------------------------
-- 8. ANONYMOUS SITE VISITOR ANALYTICS (Privacy-First: UUID only, no PII/IP)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.site_visitors (
  client_id text PRIMARY KEY CHECK (client_id ~ '^[A-Za-z0-9_-]{8,64}$'),
  first_seen_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  visit_count integer NOT NULL DEFAULT 1 CHECK (visit_count >= 1),
  last_zone_id text NULL CHECK (
    last_zone_id IS NULL OR last_zone_id IN ('A1', 'A2', 'B', 'E1', 'E2', 'E3', 'N1', 'N2', 'W1', 'W2', 'W3')
  )
);

CREATE TABLE IF NOT EXISTS public.site_daily_visitors (
  visit_date date NOT NULL,
  client_id text NOT NULL CHECK (client_id ~ '^[A-Za-z0-9_-]{8,64}$'),
  visit_count integer NOT NULL DEFAULT 1 CHECK (visit_count >= 1),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (visit_date, client_id)
);

CREATE INDEX IF NOT EXISTS idx_site_visitors_last_seen
  ON public.site_visitors (last_seen_at DESC);

CREATE INDEX IF NOT EXISTS idx_site_visitors_last_zone
  ON public.site_visitors (last_zone_id)
  WHERE last_zone_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_site_daily_visitors_date
  ON public.site_daily_visitors (visit_date DESC);

ALTER TABLE public.site_visitors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_daily_visitors ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.site_visitors FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.site_daily_visitors FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.record_site_visit(
  p_client_id text,
  p_zone_id text DEFAULT NULL,
  p_is_new_session boolean DEFAULT false
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_client_id text;
  v_zone_id text;
  v_today_bkk date;
  v_should_inc boolean;
  v_last_seen timestamptz;
BEGIN
  IF now() >= timestamptz '2026-12-20 23:59:00+07' THEN
    RETURN;
  END IF;

  v_client_id := btrim(COALESCE(p_client_id, ''));
  IF v_client_id !~ '^[A-Za-z0-9_-]{8,64}$' THEN
    RETURN;
  END IF;

  v_zone_id := NULLIF(upper(btrim(COALESCE(p_zone_id, ''))), '');
  IF v_zone_id IS NOT NULL
     AND v_zone_id NOT IN ('A1', 'A2', 'B', 'E1', 'E2', 'E3', 'N1', 'N2', 'W1', 'W2', 'W3') THEN
    v_zone_id := NULL;
  END IF;

  v_today_bkk := (now() AT TIME ZONE 'Asia/Bangkok')::date;

  PERFORM pg_advisory_xact_lock(hashtext('visit_rec:' || v_client_id));

  SELECT last_seen_at INTO v_last_seen
  FROM public.site_visitors
  WHERE client_id = v_client_id;

  v_should_inc := (
    v_last_seen IS NULL
    OR (COALESCE(p_is_new_session, false) AND v_last_seen < now() - interval '10 minutes')
    OR v_last_seen < now() - interval '30 minutes'
  );

  INSERT INTO public.site_visitors (client_id, first_seen_at, last_seen_at, visit_count, last_zone_id)
  VALUES (v_client_id, now(), now(), 1, v_zone_id)
  ON CONFLICT (client_id) DO UPDATE
  SET
    last_seen_at = now(),
    visit_count = public.site_visitors.visit_count + CASE WHEN v_should_inc THEN 1 ELSE 0 END,
    last_zone_id = COALESCE(EXCLUDED.last_zone_id, public.site_visitors.last_zone_id);

  INSERT INTO public.site_daily_visitors (visit_date, client_id, visit_count, last_seen_at)
  VALUES (v_today_bkk, v_client_id, 1, now())
  ON CONFLICT (visit_date, client_id) DO UPDATE
  SET
    last_seen_at = now(),
    visit_count = public.site_daily_visitors.visit_count + CASE WHEN v_should_inc THEN 1 ELSE 0 END;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_get_analytics(p_passcode text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_today_bkk date;
  v_total_unique bigint := 0;
  v_total_visits bigint := 0;
  v_today_unique bigint := 0;
  v_active_15m bigint := 0;
  v_active_24h bigint := 0;
  v_total_msgs bigint := 0;
  v_visible_msgs bigint := 0;
  v_hidden_msgs bigint := 0;
  v_reported_msgs bigint := 0;
  v_daily jsonb := '[]'::jsonb;
  v_zones jsonb := '[]'::jsonb;
BEGIN
  PERFORM public.private_verify_admin(p_passcode);

  v_today_bkk := (now() AT TIME ZONE 'Asia/Bangkok')::date;

  SELECT
    COUNT(*)::bigint,
    COALESCE(SUM(visit_count), 0)::bigint,
    COUNT(*) FILTER (WHERE last_seen_at >= now() - interval '15 minutes')::bigint,
    COUNT(*) FILTER (WHERE last_seen_at >= now() - interval '24 hours')::bigint
  INTO v_total_unique, v_total_visits, v_active_15m, v_active_24h
  FROM public.site_visitors;

  SELECT COUNT(*)::bigint
  INTO v_today_unique
  FROM public.site_daily_visitors
  WHERE visit_date = v_today_bkk;

  SELECT
    COUNT(*)::bigint,
    COUNT(*) FILTER (WHERE NOT is_hidden)::bigint,
    COUNT(*) FILTER (WHERE is_hidden)::bigint,
    COUNT(*) FILTER (WHERE report_count > 0)::bigint
  INTO v_total_msgs, v_visible_msgs, v_hidden_msgs, v_reported_msgs
  FROM public.messages;

  SELECT COALESCE(jsonb_agg(row_to_json(d) ORDER BY d.visit_date DESC), '[]'::jsonb)
  INTO v_daily
  FROM (
    SELECT
      visit_date,
      COUNT(*)::bigint AS unique_visitors,
      COALESCE(SUM(visit_count), 0)::bigint AS visits
    FROM public.site_daily_visitors
    GROUP BY visit_date
    ORDER BY visit_date DESC
    LIMIT 14
  ) d;

  SELECT COALESCE(jsonb_agg(row_to_json(z) ORDER BY z.visitors DESC, z.messages DESC, z.zone_id ASC), '[]'::jsonb)
  INTO v_zones
  FROM (
    SELECT
      all_zones.zone_id,
      COALESCE(v.cnt, 0)::bigint AS visitors,
      COALESCE(m.cnt, 0)::bigint AS messages
    FROM (
      VALUES ('A1'),('A2'),('B'),('E1'),('E2'),('E3'),('N1'),('N2'),('W1'),('W2'),('W3')
    ) AS all_zones(zone_id)
    LEFT JOIN (
      SELECT last_zone_id AS zone_id, COUNT(*)::bigint AS cnt
      FROM public.site_visitors
      WHERE last_zone_id IS NOT NULL
      GROUP BY last_zone_id
    ) v ON v.zone_id = all_zones.zone_id
    LEFT JOIN (
      SELECT zone_id, COUNT(*)::bigint AS cnt
      FROM public.messages
      WHERE is_hidden = false
      GROUP BY zone_id
    ) m ON m.zone_id = all_zones.zone_id
  ) z;

  RETURN jsonb_build_object(
    'total_unique_visitors', v_total_unique,
    'total_visits', v_total_visits,
    'today_unique_visitors', v_today_unique,
    'active_last_15m', v_active_15m,
    'active_last_24h', v_active_24h,
    'total_messages', v_total_msgs,
    'visible_messages', v_visible_msgs,
    'hidden_messages', v_hidden_msgs,
    'reported_messages', v_reported_msgs,
    'daily_breakdown', v_daily,
    'zone_breakdown', v_zones
  );
END;
$$;

REVOKE ALL ON FUNCTION public.record_site_visit(text, text, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_site_visit(text, text, boolean) TO anon, authenticated;

REVOKE ALL ON FUNCTION public.admin_get_analytics(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_get_analytics(text) TO anon, authenticated;

-- ----------------------------------------------------------------------------
-- 8B. DATA EXPIRY CLEANUP (Dec 20, 2026 23:59 ICT = 2026-12-20 16:59:00+00 UTC)
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.cleanup_expired_concert_chats()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_deleted integer := 0;
BEGIN
  -- Only purge once we pass December 20, 2026 23:59:00 Asia/Bangkok (UTC+7)
  IF now() >= timestamptz '2026-12-20 23:59:00+07' THEN
    DELETE FROM public.messages WHERE true;
    GET DIAGNOSTICS v_deleted = ROW_COUNT;

    DELETE FROM public.site_daily_visitors WHERE true;
    DELETE FROM public.site_visitors WHERE true;
    DELETE FROM public.admin_auth_attempts WHERE true;
    PERFORM setval('public.admin_auth_window_start_seq', 1, false);
    PERFORM setval('public.admin_auth_fail_count_seq', 1, false);
  END IF;
  RETURN v_deleted;
END;
$$;

-- ----------------------------------------------------------------------------
-- 9. EXPLICIT LEAST-PRIVILEGE PERMISSIONS (Revoke default PUBLIC EXECUTE)
-- ----------------------------------------------------------------------------

REVOKE ALL ON TABLE public.messages FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON TABLE public.messages TO anon, authenticated;

REVOKE ALL ON TABLE public.message_reports FROM PUBLIC, anon, authenticated;
GRANT INSERT ON TABLE public.message_reports TO anon, authenticated;

REVOKE ALL ON TABLE public.app_settings FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.admin_auth_attempts FROM PUBLIC, anon, authenticated;
REVOKE ALL ON SEQUENCE public.admin_auth_attempts_id_seq FROM PUBLIC, anon, authenticated;
REVOKE ALL ON SEQUENCE public.admin_auth_window_start_seq FROM PUBLIC, anon, authenticated;
REVOKE ALL ON SEQUENCE public.admin_auth_fail_count_seq FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.has_blocked_content(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.validate_and_rate_limit_message() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.validate_and_rate_limit_report() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.handle_new_message_report() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.private_verify_admin(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.cleanup_expired_concert_chats() FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.get_zone_message_counts() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_zone_message_counts() TO anon, authenticated;

REVOKE ALL ON FUNCTION public.get_zone_room_counts(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_zone_room_counts(text) TO anon, authenticated;

REVOKE ALL ON FUNCTION public.admin_list_messages(text, boolean, text, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_list_messages(text, boolean, text, integer) TO anon, authenticated;

REVOKE ALL ON FUNCTION public.admin_set_message_hidden(text, uuid, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_set_message_hidden(text, uuid, boolean) TO anon, authenticated;

-- Admin: List accounts that have posted at least 1 message in chat
CREATE OR REPLACE FUNCTION public.admin_list_chat_accounts(
  p_passcode text,
  p_zone_id text DEFAULT NULL
)
RETURNS TABLE (
  client_id text,
  latest_nickname text,
  avatar_color text,
  nicknames text[],
  zones text[],
  message_count bigint,
  visible_count bigint,
  hidden_count bigint,
  reported_count bigint,
  first_message_at timestamptz,
  last_message_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_zone text;
BEGIN
  PERFORM public.private_verify_admin(p_passcode);

  v_zone := NULLIF(upper(btrim(COALESCE(p_zone_id, ''))), '');

  RETURN QUERY
  SELECT
    m.client_id,
    (array_agg(m.nickname ORDER BY m.created_at DESC))[1] AS latest_nickname,
    (array_agg(m.avatar_color ORDER BY m.created_at DESC))[1] AS avatar_color,
    ARRAY(
      SELECT DISTINCT n.nickname
      FROM public.messages n
      WHERE n.client_id = m.client_id
        AND (v_zone IS NULL OR n.zone_id = v_zone)
    ) AS nicknames,
    ARRAY(
      SELECT DISTINCT z.zone_id
      FROM public.messages z
      WHERE z.client_id = m.client_id
        AND (v_zone IS NULL OR z.zone_id = v_zone)
      ORDER BY z.zone_id ASC
    ) AS zones,
    COUNT(*)::bigint AS message_count,
    COUNT(*) FILTER (WHERE NOT m.is_hidden)::bigint AS visible_count,
    COUNT(*) FILTER (WHERE m.is_hidden)::bigint AS hidden_count,
    COUNT(*) FILTER (WHERE m.report_count > 0)::bigint AS reported_count,
    MIN(m.created_at) AS first_message_at,
    MAX(m.created_at) AS last_message_at
  FROM public.messages m
  WHERE v_zone IS NULL OR m.zone_id = v_zone
  GROUP BY m.client_id
  ORDER BY MAX(m.created_at) DESC
  LIMIT 500;
END;
$$;

-- Admin: List all messages sent by a specific account (client_id)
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

REVOKE ALL ON FUNCTION public.admin_list_chat_accounts(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_list_chat_accounts(text, text) TO anon, authenticated;

REVOKE ALL ON FUNCTION public.admin_list_account_messages(text, text, text, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_list_account_messages(text, text, text, integer) TO anon, authenticated;

-- ----------------------------------------------------------------------------
-- 10. SUPABASE REALTIME SETUP
-- ----------------------------------------------------------------------------

-- REPLICA IDENTITY FULL ensures filtered UPDATE events (e.g. when is_hidden flips to true)
-- broadcast cleanly to clients subscribed with filter zone_id=eq.<ZONE>
ALTER TABLE public.messages REPLICA IDENTITY FULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'messages'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;
  END IF;
END;
$$;

-- ----------------------------------------------------------------------------
-- 11. OPTIONAL SCHEDULED CLEANUP (pg_cron)
-- ----------------------------------------------------------------------------
-- Option A (Recommended if pg_cron extension is enabled in Supabase Database -> Extensions):
-- Uncomment the 2 statements below after enabling pg_cron:
--
-- CREATE EXTENSION IF NOT EXISTS pg_cron;
-- SELECT cron.schedule(
--   'purge-tattoo-stadium-chats-after-dec20-2026',
--   '0 17 20 12 *',  -- 00:00 ICT on Dec 21, 2026 (17:00 UTC on Dec 20)
--   $$SELECT public.cleanup_expired_concert_chats();$$
-- );
--
-- Option B (Manual one-shot cleanup query to run after Dec 20, 2026 23:59 ICT):
-- TRUNCATE TABLE public.message_reports, public.messages, public.admin_auth_attempts RESTART IDENTITY;
