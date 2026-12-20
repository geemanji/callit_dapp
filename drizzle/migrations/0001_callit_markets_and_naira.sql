CREATE TYPE public.app_role AS ENUM ('staff');
CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  UNIQUE (user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Players read their own roles" ON public.user_roles FOR SELECT TO authenticated USING (user_id = (select auth.uid()));

CREATE FUNCTION public.has_role(_user_id uuid, _role public.app_role) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated, service_role;

CREATE TABLE public.markets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  topic text NOT NULL,
  question text NOT NULL,
  options jsonb NOT NULL,
  closes_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'open',
  result_index int,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  settled_at timestamptz
);
CREATE INDEX markets_status_idx ON public.markets (status, closes_at);
CREATE TABLE public.market_positions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  market_id uuid NOT NULL REFERENCES public.markets(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  option_index int NOT NULL,
  stake_cents bigint NOT NULL,
  payout_cents bigint NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX market_positions_market_idx ON public.market_positions (market_id);
CREATE INDEX market_positions_user_idx ON public.market_positions (user_id, created_at DESC);
GRANT ALL ON public.markets, public.market_positions TO service_role;
ALTER TABLE public.markets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.market_positions ENABLE ROW LEVEL SECURITY;

CREATE FUNCTION public.list_markets() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_uid uuid := auth.uid(); v_staff boolean;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'NOT_SIGNED_IN'; END IF;
  v_staff := has_role(v_uid, 'staff');
  RETURN jsonb_build_object('isStaff', v_staff, 'markets', (
    SELECT coalesce(jsonb_agg(x.j ORDER BY x.ord, x.closes_at), '[]'::jsonb) FROM (
      SELECT m.closes_at,
        CASE WHEN m.status = 'open' AND m.closes_at > now() THEN 0 WHEN m.status = 'open' THEN 1 ELSE 2 END AS ord,
        jsonb_build_object('id', m.id, 'topic', m.topic, 'question', m.question, 'closesAt', m.closes_at,
          'status', CASE WHEN m.status = 'open' AND m.closes_at <= now() THEN 'closed' ELSE m.status END,
          'resultIndex', m.result_index,
          'poolCents', (SELECT coalesce(sum(stake_cents), 0) FROM market_positions p WHERE p.market_id = m.id),
          'myPayoutCents', (SELECT coalesce(sum(payout_cents), 0) FROM market_positions p WHERE p.market_id = m.id AND p.user_id = v_uid),
          'options', (SELECT jsonb_agg(jsonb_build_object('label', o.label,
              'poolCents', (SELECT coalesce(sum(stake_cents), 0) FROM market_positions p WHERE p.market_id = m.id AND p.option_index = o.ord - 1),
              'myStakeCents', (SELECT coalesce(sum(stake_cents), 0) FROM market_positions p WHERE p.market_id = m.id AND p.option_index = o.ord - 1 AND p.user_id = v_uid)
            ) ORDER BY o.ord) FROM jsonb_array_elements_text(m.options) WITH ORDINALITY AS o(label, ord))
        ) AS j
      FROM markets m
      WHERE (m.status = 'open' AND (m.closes_at > now() OR v_staff))
         OR EXISTS (SELECT 1 FROM market_positions p WHERE p.market_id = m.id AND p.user_id = v_uid
                      AND (m.status = 'open' OR m.settled_at > now() - interval '30 days'))
      ORDER BY 2, 1 LIMIT 60
    ) x));
END $$;

CREATE FUNCTION public.place_market_stake(p_market uuid, p_index int, p_stake bigint) RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_uid uuid := auth.uid(); v_m markets%ROWTYPE; v_balance bigint;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'NOT_SIGNED_IN'; END IF;
  IF p_stake < 10000 OR p_stake > 10000000 THEN RAISE EXCEPTION 'BAD_AMOUNT'; END IF;
  PERFORM ensure_account_for(v_uid);
  SELECT * INTO v_m FROM markets WHERE id = p_market FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'NOT_FOUND'; END IF;
  IF v_m.status <> 'open' OR v_m.closes_at <= now() THEN RAISE EXCEPTION 'MARKET_CLOSED'; END IF;
  IF p_index < 0 OR p_index >= jsonb_array_length(v_m.options) THEN RAISE EXCEPTION 'NOT_FOUND'; END IF;
  v_balance := wallet_move(v_uid, -p_stake, 'market_stake', left(v_m.question, 80));
  INSERT INTO market_positions (market_id, user_id, option_index, stake_cents) VALUES (p_market, v_uid, p_index, p_stake);
  RETURN v_balance;
END $$;

CREATE FUNCTION public.create_market(p_topic text, p_question text, p_options jsonb, p_closes timestamptz) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_uid uuid := auth.uid(); v_id uuid;
BEGIN
  IF v_uid IS NULL OR NOT has_role(v_uid, 'staff') THEN RAISE EXCEPTION 'NOT_STAFF'; END IF;
  IF jsonb_typeof(p_options) <> 'array' OR jsonb_array_length(p_options) NOT BETWEEN 2 AND 4 OR p_closes <= now() THEN
    RAISE EXCEPTION 'BAD_AMOUNT';
  END IF;
  INSERT INTO markets (topic, question, options, closes_at, created_by)
  VALUES (p_topic, p_question, p_options, p_closes, v_uid) RETURNING id INTO v_id;
  RETURN v_id;
END $$;

-- p_result is the winning outcome, or -1 to cancel the question and return every stake.
CREATE FUNCTION public.settle_market(p_market uuid, p_result int) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_uid uuid := auth.uid(); v_m markets%ROWTYPE; v_pool bigint; v_win bigint; v_p record; v_pay bigint;
BEGIN
  IF v_uid IS NULL OR NOT has_role(v_uid, 'staff') THEN RAISE EXCEPTION 'NOT_STAFF'; END IF;
  SELECT * INTO v_m FROM markets WHERE id = p_market FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'NOT_FOUND'; END IF;
  IF v_m.status <> 'open' THEN RAISE EXCEPTION 'NOT_CURRENT'; END IF;
  IF p_result >= jsonb_array_length(v_m.options) THEN RAISE EXCEPTION 'NOT_FOUND'; END IF;
  SELECT coalesce(sum(stake_cents), 0), coalesce(sum(stake_cents) FILTER (WHERE option_index = p_result), 0)
    INTO v_pool, v_win FROM market_positions WHERE market_id = p_market;
  IF p_result < 0 OR v_win = 0 THEN
    FOR v_p IN SELECT id, user_id, stake_cents FROM market_positions WHERE market_id = p_market LOOP
      PERFORM wallet_move(v_p.user_id, v_p.stake_cents, 'refund', left(v_m.question, 80));
    END LOOP;
    UPDATE markets SET status = 'void', result_index = CASE WHEN p_result >= 0 THEN p_result END, settled_at = now() WHERE id = p_market;
  ELSE
    FOR v_p IN SELECT id, user_id, stake_cents FROM market_positions WHERE market_id = p_market AND option_index = p_result LOOP
      v_pay := floor(v_p.stake_cents::numeric * v_pool / v_win);
      PERFORM wallet_move(v_p.user_id, v_pay, 'market_win', left(v_m.question, 80));
      UPDATE market_positions SET payout_cents = v_pay WHERE id = v_p.id;
    END LOOP;
    UPDATE markets SET status = 'settled', result_index = p_result, settled_at = now() WHERE id = p_market;
  END IF;
END $$;

REVOKE EXECUTE ON FUNCTION public.list_markets(), public.place_market_stake(uuid, int, bigint),
  public.create_market(text, text, jsonb, timestamptz), public.settle_market(uuid, int) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_markets(), public.place_market_stake(uuid, int, bigint),
  public.create_market(text, text, jsonb, timestamptz), public.settle_market(uuid, int) TO authenticated, service_role;

-- Naira limits (amounts are kobo) ---------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.deposit_funds(p_amount bigint) RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'NOT_SIGNED_IN'; END IF;
  IF p_amount < 50000 OR p_amount > 100000000 THEN RAISE EXCEPTION 'BAD_AMOUNT'; END IF;
  PERFORM ensure_account_for(v_uid);
  RETURN wallet_move(v_uid, p_amount, 'deposit', NULL);
END $$;

CREATE OR REPLACE FUNCTION public.withdraw_funds(p_amount bigint) RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'NOT_SIGNED_IN'; END IF;
  IF p_amount < 50000 THEN RAISE EXCEPTION 'BAD_AMOUNT'; END IF;
  PERFORM ensure_account_for(v_uid);
  RETURN wallet_move(v_uid, -p_amount, 'withdrawal', NULL);
END $$;

CREATE OR REPLACE FUNCTION public.start_round(p_topic text, p_stake bigint) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_uid uuid := auth.uid(); v_q questions%ROWTYPE; v_mult numeric; v_id uuid;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'NOT_SIGNED_IN'; END IF;
  IF p_stake < 10000 OR p_stake > 10000000 THEN RAISE EXCEPTION 'BAD_AMOUNT'; END IF;
  PERFORM ensure_account_for(v_uid);
  UPDATE predictions SET status = 'lost', answered_at = now() WHERE user_id = v_uid AND status = 'open';
  SELECT * INTO v_q FROM questions q
   WHERE q.topic = p_topic
     AND NOT EXISTS (SELECT 1 FROM predictions p WHERE p.user_id = v_uid AND p.question_id = q.id)
   ORDER BY random() LIMIT 1;
  IF NOT FOUND THEN RETURN NULL; END IF;
  v_mult := CASE v_q.difficulty WHEN 'easy' THEN 1.4 WHEN 'hard' THEN 2.2 ELSE 1.7 END;
  PERFORM wallet_move(v_uid, -p_stake, 'stake', v_q.topic);
  INSERT INTO predictions (user_id, question_id, topic, stake_cents, multiplier)
  VALUES (v_uid, v_q.id, v_q.topic, p_stake, v_mult) RETURNING id INTO v_id;
  RETURN jsonb_build_object('id', v_id, 'topic', v_q.topic, 'question', v_q.body, 'options', v_q.options,
    'difficulty', v_q.difficulty, 'multiplier', v_mult, 'stakeCents', p_stake, 'seconds', 20);
END $$;

CREATE OR REPLACE FUNCTION public.create_session(p_topic text, p_stake bigint, p_funding text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_uid uuid := auth.uid(); v_code text; v_id uuid;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'NOT_SIGNED_IN'; END IF;
  IF p_stake < 10000 OR p_stake > 10000000 THEN RAISE EXCEPTION 'BAD_AMOUNT'; END IF;
  IF p_funding NOT IN ('creator', 'each') THEN RAISE EXCEPTION 'BAD_AMOUNT'; END IF;
  PERFORM ensure_account_for(v_uid);
  LOOP
    SELECT string_agg(substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 1 + floor(random() * 31)::int, 1), '')
      INTO v_code FROM generate_series(1, 6);
    EXIT WHEN NOT EXISTS (SELECT 1 FROM game_sessions WHERE code = v_code);
  END LOOP;
  PERFORM wallet_move(v_uid, -p_stake, 'session_stake', left(p_topic, 60));
  INSERT INTO game_sessions (code, creator_id, topic, stake_cents, funding, pot_cents)
  VALUES (v_code, v_uid, left(p_topic, 60), p_stake, p_funding, p_stake) RETURNING id INTO v_id;
  INSERT INTO session_players (session_id, user_id) VALUES (v_id, v_uid);
  RETURN v_id;
END $$;

CREATE OR REPLACE FUNCTION public.get_leaderboard(p_days int) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH plays AS (
    SELECT user_id, payout_cents FROM predictions
     WHERE status IN ('won', 'lost') AND started_at > now() - make_interval(days => p_days)
    UNION ALL
    SELECT mp.user_id, mp.payout_cents FROM market_positions mp JOIN markets m ON m.id = mp.market_id
     WHERE m.status = 'settled' AND m.settled_at > now() - make_interval(days => p_days)
  ), s AS (
    SELECT user_id, sum(payout_cents) AS won, count(*) FILTER (WHERE payout_cents > 0) AS correct, count(*) AS played
      FROM plays GROUP BY user_id
  ), r AS (
    SELECT s.*, rank() OVER (ORDER BY won DESC, correct DESC) AS rnk FROM s
  )
  SELECT coalesce(jsonb_agg(jsonb_build_object('rank', r.rnk, 'name', p.display_name, 'wonCents', r.won,
           'correct', r.correct, 'played', r.played, 'isMe', r.user_id = auth.uid()) ORDER BY r.rnk, p.display_name), '[]'::jsonb)
    FROM r JOIN profiles p ON p.id = r.user_id
   WHERE r.rnk <= 50 OR r.user_id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.get_me() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_uid uuid := auth.uid(); v_out jsonb;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'NOT_SIGNED_IN'; END IF;
  PERFORM ensure_account_for(v_uid);
  SELECT jsonb_build_object(
    'id', p.id, 'displayName', p.display_name, 'email', coalesce(auth.jwt() ->> 'email', ''), 'topics', to_jsonb(p.topics),
    'balanceCents', w.balance_cents, 'isStaff', has_role(v_uid, 'staff'),
    'played', (SELECT count(*) FROM predictions WHERE user_id = v_uid AND status IN ('won', 'lost'))
            + (SELECT count(*) FROM market_positions mp JOIN markets m ON m.id = mp.market_id WHERE mp.user_id = v_uid AND m.status = 'settled'),
    'correct', (SELECT count(*) FROM predictions WHERE user_id = v_uid AND status = 'won')
             + (SELECT count(*) FROM market_positions WHERE user_id = v_uid AND payout_cents > 0),
    'wonCents', (SELECT coalesce(sum(payout_cents), 0) FROM predictions WHERE user_id = v_uid)
               + (SELECT coalesce(sum(payout_cents), 0) FROM market_positions WHERE user_id = v_uid)
               + (SELECT coalesce(sum(payout_cents), 0) FROM session_players WHERE user_id = v_uid),
    'sessionsWon', (SELECT count(*) FROM session_players WHERE user_id = v_uid AND payout_cents > 0)
  ) INTO v_out FROM profiles p JOIN wallets w ON w.user_id = p.id WHERE p.id = v_uid;
  RETURN v_out;
END $$;