CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text NOT NULL,
  topics text[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.wallets (
  user_id uuid PRIMARY KEY,
  balance_cents bigint NOT NULL DEFAULT 0 CHECK (balance_cents >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.wallet_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  kind text NOT NULL,
  amount_cents bigint NOT NULL,
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX wallet_transactions_user_idx ON public.wallet_transactions (user_id, created_at DESC);

CREATE TABLE public.questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  topic text NOT NULL,
  body text NOT NULL,
  options jsonb NOT NULL,
  correct_index int NOT NULL,
  difficulty text NOT NULL DEFAULT 'medium',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX questions_topic_idx ON public.questions (topic);

CREATE TABLE public.predictions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  question_id uuid NOT NULL REFERENCES public.questions(id) ON DELETE CASCADE,
  topic text NOT NULL,
  stake_cents bigint NOT NULL,
  multiplier numeric(4,2) NOT NULL,
  status text NOT NULL DEFAULT 'open',
  picked_index int,
  payout_cents bigint NOT NULL DEFAULT 0,
  started_at timestamptz NOT NULL DEFAULT now(),
  answered_at timestamptz,
  UNIQUE (user_id, question_id)
);
CREATE INDEX predictions_user_idx ON public.predictions (user_id, started_at DESC);
CREATE INDEX predictions_question_idx ON public.predictions (question_id);

CREATE TABLE public.game_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  creator_id uuid NOT NULL,
  topic text NOT NULL,
  stake_cents bigint NOT NULL,
  funding text NOT NULL CHECK (funding IN ('creator', 'each')),
  question_count int NOT NULL DEFAULT 5,
  status text NOT NULL DEFAULT 'lobby',
  pot_cents bigint NOT NULL DEFAULT 0,
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX game_sessions_creator_idx ON public.game_sessions (creator_id);

CREATE TABLE public.session_players (
  session_id uuid NOT NULL REFERENCES public.game_sessions(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  joined_at timestamptz NOT NULL DEFAULT now(),
  score int NOT NULL DEFAULT 0,
  time_ms int NOT NULL DEFAULT 0,
  current_index int NOT NULL DEFAULT 0,
  question_served_at timestamptz,
  finished_at timestamptz,
  payout_cents bigint NOT NULL DEFAULT 0,
  PRIMARY KEY (session_id, user_id)
);
CREATE INDEX session_players_user_idx ON public.session_players (user_id, joined_at DESC);

CREATE TABLE public.session_invites (
  session_id uuid NOT NULL REFERENCES public.game_sessions(id) ON DELETE CASCADE,
  email text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (session_id, email)
);
CREATE INDEX session_invites_email_idx ON public.session_invites (email);

CREATE TABLE public.session_questions (
  session_id uuid NOT NULL REFERENCES public.game_sessions(id) ON DELETE CASCADE,
  idx int NOT NULL,
  body text NOT NULL,
  options jsonb NOT NULL,
  correct_index int NOT NULL,
  PRIMARY KEY (session_id, idx)
);

CREATE TABLE public.session_answers (
  session_id uuid NOT NULL REFERENCES public.game_sessions(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  idx int NOT NULL,
  picked_index int,
  correct boolean NOT NULL,
  ms int NOT NULL,
  PRIMARY KEY (session_id, user_id, idx)
);

GRANT SELECT ON public.profiles, public.wallets, public.wallet_transactions, public.predictions TO authenticated;
GRANT UPDATE (display_name, topics) ON public.profiles TO authenticated;
GRANT ALL ON public.profiles, public.wallets, public.wallet_transactions, public.questions, public.predictions,
  public.game_sessions, public.session_players, public.session_invites, public.session_questions, public.session_answers TO service_role;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wallet_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.predictions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.session_players ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.session_invites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.session_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.session_answers ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Players read their own profile" ON public.profiles FOR SELECT TO authenticated USING (id = (select auth.uid()));
CREATE POLICY "Players edit their own profile" ON public.profiles FOR UPDATE TO authenticated USING (id = (select auth.uid())) WITH CHECK (id = (select auth.uid()));
CREATE POLICY "Players read their own wallet" ON public.wallets FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE POLICY "Players read their own wallet history" ON public.wallet_transactions FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE POLICY "Players read their own calls" ON public.predictions FOR SELECT TO authenticated USING (user_id = (select auth.uid()));

-- Internal helpers -----------------------------------------------------------------------------------------------
CREATE FUNCTION public.ensure_account_for(p_user uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO profiles (id, display_name)
  VALUES (p_user, left(coalesce(nullif(split_part(coalesce(auth.jwt() ->> 'email', ''), '@', 1), ''), 'Player'), 24))
  ON CONFLICT DO NOTHING;
  INSERT INTO wallets (user_id) VALUES (p_user) ON CONFLICT DO NOTHING;
END $$;

CREATE FUNCTION public.wallet_move(p_user uuid, p_amount bigint, p_kind text, p_note text) RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_balance bigint;
BEGIN
  UPDATE wallets SET balance_cents = balance_cents + p_amount, updated_at = now()
   WHERE user_id = p_user AND balance_cents + p_amount >= 0
   RETURNING balance_cents INTO v_balance;
  IF NOT FOUND THEN RAISE EXCEPTION 'INSUFFICIENT_FUNDS'; END IF;
  INSERT INTO wallet_transactions (user_id, kind, amount_cents, note) VALUES (p_user, p_kind, p_amount, p_note);
  RETURN v_balance;
END $$;

CREATE FUNCTION public.session_tick(p_session uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_s game_sessions%ROWTYPE;
  v_pl record;
  v_winners uuid[];
  v_share bigint;
  v_rest bigint;
  v_w uuid;
BEGIN
  SELECT * INTO v_s FROM game_sessions WHERE id = p_session FOR UPDATE;
  IF NOT FOUND OR v_s.status <> 'live' THEN RETURN; END IF;
  FOR v_pl IN
    SELECT user_id, current_index FROM session_players
     WHERE session_id = p_session AND finished_at IS NULL
       AND question_served_at IS NOT NULL AND question_served_at < now() - interval '24 seconds'
  LOOP
    INSERT INTO session_answers (session_id, user_id, idx, picked_index, correct, ms)
    VALUES (p_session, v_pl.user_id, v_pl.current_index, NULL, false, 20000) ON CONFLICT DO NOTHING;
    UPDATE session_players
       SET current_index = current_index + 1, time_ms = time_ms + 20000, question_served_at = NULL,
           finished_at = CASE WHEN current_index + 1 >= v_s.question_count THEN now() END
     WHERE session_id = p_session AND user_id = v_pl.user_id;
  END LOOP;
  IF NOT EXISTS (SELECT 1 FROM session_players WHERE session_id = p_session AND finished_at IS NULL)
     OR now() > v_s.started_at + make_interval(secs => v_s.question_count * 25 + 120) THEN
    SELECT array_agg(user_id ORDER BY joined_at) INTO v_winners FROM (
      SELECT user_id, joined_at, rank() OVER (ORDER BY score DESC, time_ms ASC) AS r
        FROM session_players WHERE session_id = p_session
    ) x WHERE r = 1;
    v_share := v_s.pot_cents / array_length(v_winners, 1);
    v_rest := v_s.pot_cents - v_share * array_length(v_winners, 1);
    FOREACH v_w IN ARRAY v_winners LOOP
      IF v_share + v_rest > 0 THEN
        PERFORM wallet_move(v_w, v_share + v_rest, 'session_win', v_s.topic);
      END IF;
      UPDATE session_players SET payout_cents = v_share + v_rest WHERE session_id = p_session AND user_id = v_w;
      v_rest := 0;
    END LOOP;
    UPDATE game_sessions SET status = 'finished', finished_at = now() WHERE id = p_session;
  END IF;
END $$;

-- Account and wallet ----------------------------------------------------------------------------------------------
CREATE FUNCTION public.get_me() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_uid uuid := auth.uid(); v_out jsonb;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'NOT_SIGNED_IN'; END IF;
  PERFORM ensure_account_for(v_uid);
  SELECT jsonb_build_object(
    'id', p.id, 'displayName', p.display_name, 'email', coalesce(auth.jwt() ->> 'email', ''), 'topics', to_jsonb(p.topics),
    'balanceCents', w.balance_cents,
    'played', (SELECT count(*) FROM predictions WHERE user_id = v_uid AND status IN ('won', 'lost')),
    'correct', (SELECT count(*) FROM predictions WHERE user_id = v_uid AND status = 'won'),
    'wonCents', (SELECT coalesce(sum(payout_cents), 0) FROM predictions WHERE user_id = v_uid)
               + (SELECT coalesce(sum(payout_cents), 0) FROM session_players WHERE user_id = v_uid),
    'sessionsWon', (SELECT count(*) FROM session_players WHERE user_id = v_uid AND payout_cents > 0)
  ) INTO v_out FROM profiles p JOIN wallets w ON w.user_id = p.id WHERE p.id = v_uid;
  RETURN v_out;
END $$;

CREATE FUNCTION public.deposit_funds(p_amount bigint) RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'NOT_SIGNED_IN'; END IF;
  IF p_amount < 100 OR p_amount > 100000 THEN RAISE EXCEPTION 'BAD_AMOUNT'; END IF;
  PERFORM ensure_account_for(v_uid);
  RETURN wallet_move(v_uid, p_amount, 'deposit', NULL);
END $$;

CREATE FUNCTION public.withdraw_funds(p_amount bigint) RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'NOT_SIGNED_IN'; END IF;
  IF p_amount < 100 THEN RAISE EXCEPTION 'BAD_AMOUNT'; END IF;
  PERFORM ensure_account_for(v_uid);
  RETURN wallet_move(v_uid, -p_amount, 'withdrawal', NULL);
END $$;

-- Solo calls ------------------------------------------------------------------------------------------------------
CREATE FUNCTION public.start_round(p_topic text, p_stake bigint) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_uid uuid := auth.uid(); v_q questions%ROWTYPE; v_mult numeric; v_id uuid;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'NOT_SIGNED_IN'; END IF;
  IF p_stake < 100 OR p_stake > 50000 THEN RAISE EXCEPTION 'BAD_AMOUNT'; END IF;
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

CREATE FUNCTION public.answer_round(p_id uuid, p_index int) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_uid uuid := auth.uid(); v_p predictions%ROWTYPE; v_correct int; v_payout bigint := 0; v_status text;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'NOT_SIGNED_IN'; END IF;
  SELECT * INTO v_p FROM predictions WHERE id = p_id AND user_id = v_uid FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'NOT_FOUND'; END IF;
  SELECT correct_index INTO v_correct FROM questions WHERE id = v_p.question_id;
  IF v_p.status = 'open' THEN
    IF p_index IS NOT NULL AND p_index = v_correct AND now() <= v_p.started_at + interval '24 seconds' THEN
      v_status := 'won';
      v_payout := floor(v_p.stake_cents * v_p.multiplier);
      PERFORM wallet_move(v_uid, v_payout, 'win', v_p.topic);
    ELSE
      v_status := 'lost';
    END IF;
    UPDATE predictions SET status = v_status, picked_index = p_index, payout_cents = v_payout, answered_at = now() WHERE id = p_id;
  ELSE
    v_status := v_p.status; v_payout := v_p.payout_cents;
  END IF;
  RETURN jsonb_build_object('status', v_status, 'correctIndex', v_correct, 'payoutCents', v_payout,
    'balanceCents', (SELECT balance_cents FROM wallets WHERE user_id = v_uid));
END $$;

CREATE FUNCTION public.get_leaderboard(p_days int) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH s AS (
    SELECT user_id, sum(payout_cents) AS won, count(*) FILTER (WHERE status = 'won') AS correct, count(*) AS played
      FROM predictions
     WHERE status IN ('won', 'lost') AND (p_days IS NULL OR started_at > now() - make_interval(days => p_days))
     GROUP BY user_id
  ), r AS (
    SELECT s.*, rank() OVER (ORDER BY won DESC, correct DESC) AS rnk FROM s
  )
  SELECT coalesce(jsonb_agg(jsonb_build_object('rank', r.rnk, 'name', p.display_name, 'wonCents', r.won,
           'correct', r.correct, 'played', r.played, 'isMe', r.user_id = auth.uid()) ORDER BY r.rnk, p.display_name), '[]'::jsonb)
    FROM r JOIN profiles p ON p.id = r.user_id
   WHERE r.rnk <= 50 OR r.user_id = auth.uid();
$$;

-- Group sessions --------------------------------------------------------------------------------------------------
CREATE FUNCTION public.create_session(p_topic text, p_stake bigint, p_funding text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_uid uuid := auth.uid(); v_code text; v_id uuid;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'NOT_SIGNED_IN'; END IF;
  IF p_stake < 100 OR p_stake > 50000 THEN RAISE EXCEPTION 'BAD_AMOUNT'; END IF;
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

CREATE FUNCTION public.join_session(p_code text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_uid uuid := auth.uid(); v_s game_sessions%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'NOT_SIGNED_IN'; END IF;
  PERFORM ensure_account_for(v_uid);
  SELECT * INTO v_s FROM game_sessions WHERE code = upper(trim(p_code)) FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'NOT_FOUND'; END IF;
  IF EXISTS (SELECT 1 FROM session_players WHERE session_id = v_s.id AND user_id = v_uid) THEN RETURN v_s.id; END IF;
  IF v_s.status <> 'lobby' THEN RAISE EXCEPTION 'NOT_LOBBY'; END IF;
  IF (SELECT count(*) FROM session_players WHERE session_id = v_s.id) >= 8 THEN RAISE EXCEPTION 'SESSION_FULL'; END IF;
  IF v_s.funding = 'each' THEN
    PERFORM wallet_move(v_uid, -v_s.stake_cents, 'session_stake', v_s.topic);
    UPDATE game_sessions SET pot_cents = pot_cents + v_s.stake_cents WHERE id = v_s.id;
  END IF;
  INSERT INTO session_players (session_id, user_id) VALUES (v_s.id, v_uid);
  RETURN v_s.id;
END $$;

CREATE FUNCTION public.leave_session(p_session uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_uid uuid := auth.uid(); v_s game_sessions%ROWTYPE; v_pl record;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'NOT_SIGNED_IN'; END IF;
  SELECT * INTO v_s FROM game_sessions WHERE id = p_session FOR UPDATE;
  IF NOT FOUND OR NOT EXISTS (SELECT 1 FROM session_players WHERE session_id = p_session AND user_id = v_uid) THEN
    RAISE EXCEPTION 'NOT_FOUND';
  END IF;
  IF v_s.status <> 'lobby' THEN RAISE EXCEPTION 'NOT_LOBBY'; END IF;
  IF v_s.creator_id = v_uid THEN
    IF v_s.funding = 'each' THEN
      FOR v_pl IN SELECT user_id FROM session_players WHERE session_id = p_session LOOP
        PERFORM wallet_move(v_pl.user_id, v_s.stake_cents, 'refund', v_s.topic);
      END LOOP;
    ELSE
      PERFORM wallet_move(v_uid, v_s.pot_cents, 'refund', v_s.topic);
    END IF;
    UPDATE game_sessions SET status = 'cancelled', pot_cents = 0, finished_at = now() WHERE id = p_session;
  ELSE
    IF v_s.funding = 'each' THEN
      PERFORM wallet_move(v_uid, v_s.stake_cents, 'refund', v_s.topic);
      UPDATE game_sessions SET pot_cents = pot_cents - v_s.stake_cents WHERE id = p_session;
    END IF;
    DELETE FROM session_players WHERE session_id = p_session AND user_id = v_uid;
  END IF;
END $$;

CREATE FUNCTION public.add_session_invite(p_session uuid, p_email text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_uid uuid := auth.uid(); v_s game_sessions%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'NOT_SIGNED_IN'; END IF;
  SELECT * INTO v_s FROM game_sessions WHERE id = p_session FOR UPDATE;
  IF NOT FOUND OR v_s.creator_id <> v_uid THEN RAISE EXCEPTION 'NOT_FOUND'; END IF;
  IF v_s.status <> 'lobby' THEN RAISE EXCEPTION 'NOT_LOBBY'; END IF;
  IF (SELECT count(*) FROM session_invites WHERE session_id = p_session) >= 20 THEN RAISE EXCEPTION 'SESSION_FULL'; END IF;
  INSERT INTO session_invites (session_id, email) VALUES (p_session, lower(trim(p_email))) ON CONFLICT DO NOTHING;
END $$;

CREATE FUNCTION public.begin_session(p_session uuid, p_user uuid, p_questions jsonb) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_s game_sessions%ROWTYPE;
BEGIN
  SELECT * INTO v_s FROM game_sessions WHERE id = p_session FOR UPDATE;
  IF NOT FOUND OR v_s.creator_id <> p_user THEN RAISE EXCEPTION 'NOT_FOUND'; END IF;
  IF v_s.status <> 'lobby' THEN RAISE EXCEPTION 'NOT_LOBBY'; END IF;
  IF (SELECT count(*) FROM session_players WHERE session_id = p_session) < 2 THEN RAISE EXCEPTION 'NEED_PLAYERS'; END IF;
  INSERT INTO session_questions (session_id, idx, body, options, correct_index)
  SELECT p_session, (ord - 1)::int, q ->> 'question', q -> 'options', (q ->> 'correctIndex')::int
    FROM jsonb_array_elements(p_questions) WITH ORDINALITY AS t(q, ord);
  UPDATE game_sessions SET status = 'live', started_at = now(), question_count = jsonb_array_length(p_questions)
   WHERE id = p_session;
END $$;

CREATE FUNCTION public.get_session_state(p_session uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid uuid := auth.uid(); v_s game_sessions%ROWTYPE; v_me session_players%ROWTYPE;
  v_q session_questions%ROWTYPE; v_question jsonb := NULL;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'NOT_SIGNED_IN'; END IF;
  IF NOT EXISTS (SELECT 1 FROM session_players WHERE session_id = p_session AND user_id = v_uid) THEN
    RAISE EXCEPTION 'NOT_FOUND';
  END IF;
  PERFORM session_tick(p_session);
  SELECT * INTO v_s FROM game_sessions WHERE id = p_session;
  SELECT * INTO v_me FROM session_players WHERE session_id = p_session AND user_id = v_uid;
  IF v_s.status = 'live' AND v_me.finished_at IS NULL THEN
    IF v_me.question_served_at IS NULL THEN
      UPDATE session_players SET question_served_at = now()
       WHERE session_id = p_session AND user_id = v_uid RETURNING * INTO v_me;
    END IF;
    SELECT * INTO v_q FROM session_questions WHERE session_id = p_session AND idx = v_me.current_index;
    v_question := jsonb_build_object('index', v_q.idx, 'question', v_q.body, 'options', v_q.options,
      'secondsLeft', greatest(0, 20 - floor(extract(epoch FROM now() - v_me.question_served_at))::int));
  END IF;
  RETURN jsonb_build_object(
    'id', v_s.id, 'code', v_s.code, 'topic', v_s.topic, 'stakeCents', v_s.stake_cents, 'funding', v_s.funding,
    'status', v_s.status, 'potCents', v_s.pot_cents, 'questionCount', v_s.question_count,
    'isCreator', v_s.creator_id = v_uid, 'finished', v_me.finished_at IS NOT NULL,
    'question', v_question,
    'players', (SELECT coalesce(jsonb_agg(jsonb_build_object('name', p.display_name, 'score', sp.score,
                  'finished', sp.finished_at IS NOT NULL, 'isMe', sp.user_id = v_uid, 'isHost', sp.user_id = v_s.creator_id,
                  'payoutCents', sp.payout_cents) ORDER BY sp.score DESC, sp.time_ms ASC, sp.joined_at), '[]'::jsonb)
                  FROM session_players sp JOIN profiles p ON p.id = sp.user_id WHERE sp.session_id = p_session),
    'invites', CASE WHEN v_s.creator_id = v_uid
                 THEN (SELECT coalesce(jsonb_agg(email ORDER BY created_at), '[]'::jsonb) FROM session_invites WHERE session_id = p_session)
                 ELSE '[]'::jsonb END
  );
END $$;

CREATE FUNCTION public.answer_session_question(p_session uuid, p_idx int, p_index int) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid uuid := auth.uid(); v_s game_sessions%ROWTYPE; v_me session_players%ROWTYPE;
  v_correct int; v_ok boolean; v_ms int;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'NOT_SIGNED_IN'; END IF;
  SELECT * INTO v_s FROM game_sessions WHERE id = p_session FOR UPDATE;
  SELECT * INTO v_me FROM session_players WHERE session_id = p_session AND user_id = v_uid FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'NOT_FOUND'; END IF;
  IF v_s.status <> 'live' OR v_me.finished_at IS NOT NULL OR v_me.current_index <> p_idx OR v_me.question_served_at IS NULL THEN
    RAISE EXCEPTION 'NOT_CURRENT';
  END IF;
  SELECT correct_index INTO v_correct FROM session_questions WHERE session_id = p_session AND idx = p_idx;
  v_ms := least(20000, floor(extract(epoch FROM now() - v_me.question_served_at) * 1000))::int;
  v_ok := p_index IS NOT NULL AND p_index = v_correct AND now() <= v_me.question_served_at + interval '24 seconds';
  INSERT INTO session_answers (session_id, user_id, idx, picked_index, correct, ms)
  VALUES (p_session, v_uid, p_idx, p_index, v_ok, v_ms);
  UPDATE session_players
     SET score = score + CASE WHEN v_ok THEN 1 ELSE 0 END, time_ms = time_ms + v_ms,
         current_index = current_index + 1, question_served_at = NULL,
         finished_at = CASE WHEN current_index + 1 >= v_s.question_count THEN now() END
   WHERE session_id = p_session AND user_id = v_uid;
  PERFORM session_tick(p_session);
  RETURN jsonb_build_object('correct', v_ok, 'correctIndex', v_correct);
END $$;

CREATE FUNCTION public.list_my_sessions() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_uid uuid := auth.uid(); v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'NOT_SIGNED_IN'; END IF;
  RETURN jsonb_build_object(
    'sessions', (SELECT coalesce(jsonb_agg(x.j ORDER BY x.created_at DESC), '[]'::jsonb) FROM (
        SELECT s.created_at, jsonb_build_object('id', s.id, 'code', s.code, 'topic', s.topic, 'stakeCents', s.stake_cents,
                 'funding', s.funding, 'status', s.status, 'potCents', s.pot_cents,
                 'players', (SELECT count(*) FROM session_players c WHERE c.session_id = s.id),
                 'isCreator', s.creator_id = v_uid, 'payoutCents', sp.payout_cents) AS j
          FROM session_players sp JOIN game_sessions s ON s.id = sp.session_id
         WHERE sp.user_id = v_uid AND s.status <> 'cancelled'
         ORDER BY s.created_at DESC LIMIT 30) x),
    'invites', (SELECT coalesce(jsonb_agg(jsonb_build_object('code', s.code, 'topic', s.topic, 'stakeCents', s.stake_cents,
                  'funding', s.funding, 'hostName', p.display_name) ORDER BY i.created_at DESC), '[]'::jsonb)
          FROM session_invites i JOIN game_sessions s ON s.id = i.session_id JOIN profiles p ON p.id = s.creator_id
         WHERE i.email = v_email AND v_email <> '' AND s.status = 'lobby'
           AND NOT EXISTS (SELECT 1 FROM session_players sp WHERE sp.session_id = s.id AND sp.user_id = v_uid))
  );
END $$;

REVOKE EXECUTE ON FUNCTION public.ensure_account_for(uuid), public.wallet_move(uuid, bigint, text, text),
  public.session_tick(uuid), public.begin_session(uuid, uuid, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.begin_session(uuid, uuid, jsonb) TO service_role;

REVOKE EXECUTE ON FUNCTION public.get_me(), public.deposit_funds(bigint), public.withdraw_funds(bigint),
  public.start_round(text, bigint), public.answer_round(uuid, int), public.get_leaderboard(int),
  public.create_session(text, bigint, text), public.join_session(text), public.leave_session(uuid),
  public.add_session_invite(uuid, text), public.get_session_state(uuid),
  public.answer_session_question(uuid, int, int), public.list_my_sessions() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_me(), public.deposit_funds(bigint), public.withdraw_funds(bigint),
  public.start_round(text, bigint), public.answer_round(uuid, int), public.get_leaderboard(int),
  public.create_session(text, bigint, text), public.join_session(text), public.leave_session(uuid),
  public.add_session_invite(uuid, text), public.get_session_state(uuid),
  public.answer_session_question(uuid, int, int), public.list_my_sessions() TO authenticated, service_role;