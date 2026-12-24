CREATE OR REPLACE FUNCTION public.place_market_stake(p_market uuid, p_index int, p_stake bigint) RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_uid uuid := auth.uid(); v_m markets%ROWTYPE; v_balance bigint;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'NOT_SIGNED_IN'; END IF;
  IF p_stake < 2500 OR p_stake > 10000000 THEN RAISE EXCEPTION 'BAD_AMOUNT'; END IF;
  PERFORM ensure_account_for(v_uid);
  SELECT * INTO v_m FROM markets WHERE id = p_market FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'NOT_FOUND'; END IF;
  IF v_m.status <> 'open' OR v_m.closes_at <= now() THEN RAISE EXCEPTION 'MARKET_CLOSED'; END IF;
  IF p_index < 0 OR p_index >= jsonb_array_length(v_m.options) THEN RAISE EXCEPTION 'NOT_FOUND'; END IF;
  v_balance := wallet_move(v_uid, -p_stake, 'market_stake', left(v_m.question, 80));
  INSERT INTO market_positions (market_id, user_id, option_index, stake_cents) VALUES (p_market, v_uid, p_index, p_stake);
  RETURN v_balance;
END $$;

CREATE OR REPLACE FUNCTION public.start_round(p_topic text, p_stake bigint) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_uid uuid := auth.uid(); v_q questions%ROWTYPE; v_mult numeric; v_id uuid;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'NOT_SIGNED_IN'; END IF;
  IF p_stake < 2500 OR p_stake > 10000000 THEN RAISE EXCEPTION 'BAD_AMOUNT'; END IF;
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
  IF p_stake < 2500 OR p_stake > 10000000 THEN RAISE EXCEPTION 'BAD_AMOUNT'; END IF;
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
