-- Up Migration
-- ---------------------------------------------------------------------------
-- Phase K: privacy-respecting product analytics.
--
-- One append-only table. Every row is a single product event with no personal
-- data in it: no IP, no user agent, no cookie value, no free text, no email, no
-- user id. The only identifier is `session_hash`, an HMAC of a random
-- per-tab session id keyed by a secret that is rotated every day, so the same
-- session cannot be linked across days and the raw session id is never stored.
--
-- Design rules this schema enforces (docs/analytics/EVENT-CATALOG.md):
--   1. Closed event vocabulary: an unknown event name cannot be stored.
--   2. Closed locale set, and a route that can only be a path template.
--   3. Props are a small object of scalar values, capped at 512 bytes, so a
--      free-text field (a search query, a name) cannot ride along unnoticed.
--   4. One row per (session_hash, event_id): a retried beacon is deduplicated.
--   5. Retention: purge_analytics_events() deletes raw events past the window.
-- ---------------------------------------------------------------------------

CREATE TABLE analytics_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  -- Server time the row was written. Never sent by the client.
  received_at timestamptz NOT NULL DEFAULT now(),
  -- Client time of the event, clamped by the API to a sane window around received_at.
  occurred_at timestamptz NOT NULL,
  -- Reporting day, computed by the API in the configured reporting timezone so
  -- every report groups on the same calendar day without a per-query conversion.
  occurred_day date NOT NULL,
  event_name text NOT NULL,
  locale text NOT NULL,
  -- Path template ('/cars/[id]'), never a full URL: no query string can arrive here.
  route text NOT NULL,
  -- 16-byte HMAC of the client session id, keyed by a daily-rotated secret.
  session_hash bytea NOT NULL,
  -- Client-generated id for this one event; the retry key for the unique index.
  event_id uuid NOT NULL,
  props jsonb NOT NULL DEFAULT '{}'::jsonb,
  CONSTRAINT analytics_events_name_closed CHECK (event_name IN (
    'catalog_view',
    'search_performed',
    'filter_applied',
    'vehicle_view',
    'compare_started',
    'garage_save',
    'studio_start',
    'design_created',
    'share_created',
    'auth_event'
  )),
  CONSTRAINT analytics_events_locale_closed CHECK (locale IN ('ar', 'en')),
  CONSTRAINT analytics_events_route_is_template CHECK (
    route ~ '^/[A-Za-z0-9\[\]/_-]*$' AND length(route) <= 64
  ),
  CONSTRAINT analytics_events_session_hash_16 CHECK (octet_length(session_hash) = 16),
  CONSTRAINT analytics_events_props_object CHECK (jsonb_typeof(props) = 'object'),
  CONSTRAINT analytics_events_props_small CHECK (length(props::text) <= 512),
  -- A client clock that is wildly wrong must not move an event into another
  -- reporting day silently. The API clamps first; this is the second line.
  CONSTRAINT analytics_events_day_matches_time CHECK (
    occurred_day BETWEEN (occurred_at AT TIME ZONE 'UTC')::date - 1
                     AND (occurred_at AT TIME ZONE 'UTC')::date + 1
  ),
  CONSTRAINT analytics_events_session_event_unique UNIQUE (session_hash, event_id)
);

-- Report reads are always "the last N days", so the day index carries them.
CREATE INDEX analytics_events_day_idx ON analytics_events (occurred_day);
CREATE INDEX analytics_events_name_day_idx ON analytics_events (event_name, occurred_day);
-- The three "top vehicles" lists read one property of four events.
CREATE INDEX analytics_events_vehicle_idx
  ON analytics_events ((props ->> 'vehicle_id'), event_name, occurred_day)
  WHERE props ? 'vehicle_id';

COMMENT ON TABLE analytics_events IS
  'Phase K product events. No IP, user agent, cookie, email, user id or free text may be stored here.';

-- Retention. Raw events older than the window are deleted; nothing else references them.
CREATE OR REPLACE FUNCTION purge_analytics_events(keep_days integer DEFAULT 90)
RETURNS bigint LANGUAGE plpgsql AS $$
DECLARE
  removed bigint;
BEGIN
  IF keep_days IS NULL OR keep_days < 1 OR keep_days > 3650 THEN
    RAISE EXCEPTION 'purge_analytics_events: keep_days must be between 1 and 3650 (got %)', keep_days
      USING ERRCODE = 'invalid_parameter_value';
  END IF;
  DELETE FROM analytics_events
  WHERE occurred_day < (now() AT TIME ZONE 'UTC')::date - keep_days;
  GET DIAGNOSTICS removed = ROW_COUNT;
  RETURN removed;
END $$;

COMMENT ON FUNCTION purge_analytics_events(integer) IS
  'Deletes raw analytics events older than keep_days and returns the number removed.';

-- The report every surface reads: the admin API route and tools/analytics/report.mjs.
-- One function, so the numbers the owner sees and the numbers a script prints cannot drift.
CREATE OR REPLACE FUNCTION analytics_report(
  p_days integer DEFAULT 7,
  p_timezone text DEFAULT 'Africa/Cairo'
)
RETURNS jsonb LANGUAGE plpgsql STABLE AS $$
DECLARE
  v_to date;
  v_from date;
  v_daily jsonb;
  v_by_event jsonb;
  v_viewed jsonb;
  v_compared jsonb;
  v_saved jsonb;
  v_filters jsonb;
  v_studio_started bigint;
  v_studio_sessions bigint;
  v_designs bigint;
  v_design_sessions bigint;
  v_auth jsonb;
  v_searches jsonb;
  v_catalog jsonb;
  v_total bigint;
BEGIN
  IF p_days IS NULL OR p_days < 1 OR p_days > 365 THEN
    RAISE EXCEPTION 'analytics_report: p_days must be between 1 and 365 (got %)', p_days
      USING ERRCODE = 'invalid_parameter_value';
  END IF;
  v_to := (now() AT TIME ZONE p_timezone)::date;
  v_from := v_to - (p_days - 1);

  SELECT coalesce(jsonb_agg(jsonb_build_object(
           'day', day, 'sessions', sessions, 'events', events) ORDER BY day), '[]'::jsonb)
  INTO v_daily
  FROM (
    SELECT occurred_day AS day,
           count(DISTINCT session_hash) AS sessions,
           count(*) AS events
    FROM analytics_events
    WHERE occurred_day BETWEEN v_from AND v_to
    GROUP BY occurred_day
  ) d;

  SELECT coalesce(jsonb_object_agg(event_name, n), '{}'::jsonb)
  INTO v_by_event
  FROM (
    SELECT event_name, count(*) AS n
    FROM analytics_events
    WHERE occurred_day BETWEEN v_from AND v_to
    GROUP BY event_name
  ) e;

  SELECT coalesce(jsonb_agg(jsonb_build_object('vehicle_id', vehicle_id, 'count', n) ORDER BY n DESC, vehicle_id), '[]'::jsonb)
  INTO v_viewed
  FROM (
    SELECT props ->> 'vehicle_id' AS vehicle_id, count(*) AS n
    FROM analytics_events
    WHERE occurred_day BETWEEN v_from AND v_to
      AND event_name = 'vehicle_view' AND props ? 'vehicle_id'
    GROUP BY 1 ORDER BY n DESC, 1 LIMIT 10
  ) v;

  SELECT coalesce(jsonb_agg(jsonb_build_object('vehicle_id', vehicle_id, 'count', n) ORDER BY n DESC, vehicle_id), '[]'::jsonb)
  INTO v_compared
  FROM (
    SELECT props ->> 'vehicle_id' AS vehicle_id, count(*) AS n
    FROM analytics_events
    WHERE occurred_day BETWEEN v_from AND v_to
      AND event_name = 'compare_started' AND props ? 'vehicle_id'
    GROUP BY 1 ORDER BY n DESC, 1 LIMIT 10
  ) v;

  SELECT coalesce(jsonb_agg(jsonb_build_object('vehicle_id', vehicle_id, 'count', n) ORDER BY n DESC, vehicle_id), '[]'::jsonb)
  INTO v_saved
  FROM (
    SELECT props ->> 'vehicle_id' AS vehicle_id, count(*) AS n
    FROM analytics_events
    WHERE occurred_day BETWEEN v_from AND v_to
      AND event_name = 'garage_save' AND props ? 'vehicle_id'
      AND props ->> 'action' = 'add'
    GROUP BY 1 ORDER BY n DESC, 1 LIMIT 10
  ) v;

  SELECT coalesce(jsonb_agg(jsonb_build_object('filter', filter, 'value', value, 'count', n) ORDER BY n DESC, filter, value), '[]'::jsonb)
  INTO v_filters
  FROM (
    SELECT props ->> 'filter' AS filter, props ->> 'value' AS value, count(*) AS n
    FROM analytics_events
    WHERE occurred_day BETWEEN v_from AND v_to
      AND event_name = 'filter_applied' AND props ? 'filter'
    GROUP BY 1, 2 ORDER BY n DESC LIMIT 10
  ) f;

  SELECT count(*), count(DISTINCT session_hash) INTO v_studio_started, v_studio_sessions
  FROM analytics_events
  WHERE occurred_day BETWEEN v_from AND v_to AND event_name = 'studio_start';

  SELECT count(*), count(DISTINCT session_hash) INTO v_designs, v_design_sessions
  FROM analytics_events
  WHERE occurred_day BETWEEN v_from AND v_to AND event_name = 'design_created';

  SELECT coalesce(jsonb_object_agg(k, n), '{}'::jsonb)
  INTO v_auth
  FROM (
    SELECT (props ->> 'action') || '_' || (props ->> 'result') AS k, count(*) AS n
    FROM analytics_events
    WHERE occurred_day BETWEEN v_from AND v_to AND event_name = 'auth_event'
      AND props ? 'action' AND props ? 'result'
    GROUP BY 1
  ) a;

  SELECT jsonb_build_object(
           'count', count(*),
           'zero_results', count(*) FILTER (WHERE (props ->> 'result_count')::int = 0)
         )
  INTO v_searches
  FROM analytics_events
  WHERE occurred_day BETWEEN v_from AND v_to AND event_name = 'search_performed'
    AND props ? 'result_count';

  SELECT jsonb_build_object('count', count(*), 'sessions', count(DISTINCT session_hash))
  INTO v_catalog
  FROM analytics_events
  WHERE occurred_day BETWEEN v_from AND v_to AND event_name = 'catalog_view';

  SELECT count(*) INTO v_total
  FROM analytics_events
  WHERE occurred_day BETWEEN v_from AND v_to;

  RETURN jsonb_build_object(
    'window', jsonb_build_object(
      'days', p_days, 'from', v_from, 'to', v_to, 'timezone', p_timezone
    ),
    'totals', jsonb_build_object('events', v_total, 'events_by_name', v_by_event),
    'active_sessions_daily', v_daily,
    'catalogue', v_catalog,
    'searches', v_searches,
    'filters', v_filters,
    'vehicles', jsonb_build_object('viewed', v_viewed, 'compared', v_compared, 'saved', v_saved),
    'studio', jsonb_build_object(
      'started', v_studio_started,
      'started_sessions', v_studio_sessions,
      'designs_created', v_designs,
      'design_sessions', v_design_sessions,
      'design_rate', CASE WHEN v_studio_sessions = 0 THEN NULL
                          ELSE round(v_design_sessions::numeric / v_studio_sessions, 3) END
    ),
    'auth', v_auth,
    -- Deliberately not computed: a returning-visitor rate needs a stable identifier
    -- across days, and this design stores none. See docs/analytics/EVENT-CATALOG.md.
    'returning_sessions', jsonb_build_object(
      'available', false,
      'reason', 'no identifier is stored across days; counting returning sessions would need one'
    )
  );
END $$;

COMMENT ON FUNCTION analytics_report(integer, text) IS
  'Phase K metrics for the last p_days, grouped by reporting day in p_timezone.';

-- Down Migration
DROP FUNCTION IF EXISTS analytics_report(integer, text);
DROP FUNCTION IF EXISTS purge_analytics_events(integer);
DROP TABLE IF EXISTS analytics_events;
