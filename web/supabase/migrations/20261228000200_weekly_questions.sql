-- Retain the original answer key for every round, including rounds in progress.
ALTER TABLE public.questions
  ADD COLUMN retired_at timestamptz,
  ADD COLUMN rotation_week date;

ALTER TABLE public.predictions
  DROP CONSTRAINT predictions_question_id_fkey,
  ADD CONSTRAINT predictions_question_id_fkey FOREIGN KEY (question_id)
    REFERENCES public.questions(id) ON DELETE RESTRICT;

CREATE FUNCTION public.refresh_quiz_topic(p_topic text, p_questions jsonb)
RETURNS integer LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
  v_week date := date_trunc('week', now() AT TIME ZONE 'UTC')::date;
  v_count integer;
BEGIN
  IF p_topic IS NULL OR p_topic NOT IN ('football','basketball','music','movies','science',
    'history','geography','tech','crypto','general')
    OR jsonb_typeof(p_questions) IS DISTINCT FROM 'array'
    OR jsonb_array_length(p_questions) <> 10 THEN
    RAISE EXCEPTION 'INVALID_QUESTION_BATCH';
  END IF;

  -- Serialize replicas and make retries safe after a lost HTTP response.
  PERFORM pg_advisory_xact_lock(hashtext('callit:quiz'), hashtext(p_topic));
  IF EXISTS (SELECT 1 FROM questions WHERE topic = p_topic AND rotation_week >= v_week) THEN
    RETURN 0;
  END IF;

  UPDATE questions SET retired_at = now() WHERE topic = p_topic AND retired_at IS NULL;

  INSERT INTO questions (topic, body, options, correct_index, difficulty, rotation_week)
  SELECT p_topic, trim(q.body), q.options, q.correct_index, q.difficulty, v_week
  FROM jsonb_to_recordset(p_questions) AS q(body text, options jsonb, correct_index int, difficulty text)
  WHERE length(trim(q.body)) BETWEEN 8 AND 240
    AND jsonb_array_length(q.options) = 4 AND q.correct_index BETWEEN 0 AND 3
    AND q.difficulty IN ('easy','medium','hard')
    AND (SELECT count(DISTINCT lower(trim(o))) FROM jsonb_array_elements_text(q.options) o
         WHERE length(trim(o)) BETWEEN 1 AND 80) = 4;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  IF v_count <> 10 OR (SELECT count(DISTINCT lower(regexp_replace(body, '\s+', ' ', 'g')))
      FROM questions WHERE topic = p_topic AND rotation_week = v_week) <> 10 THEN
    RAISE EXCEPTION 'INVALID_QUESTION_BATCH';
  END IF;

  DELETE FROM questions q WHERE q.topic = p_topic AND q.retired_at IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM predictions p WHERE p.question_id = q.id);
  RETURN v_count;
END $$;

REVOKE EXECUTE ON FUNCTION public.refresh_quiz_topic(text,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.refresh_quiz_topic(text,jsonb) TO service_role;

-- Lock the chosen question until the prediction references it.
CREATE OR REPLACE FUNCTION public.start_round(p_topic text, p_stake bigint) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_uid uuid := auth.uid(); v_q questions%ROWTYPE; v_mult numeric; v_id uuid;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'NOT_SIGNED_IN'; END IF;
  IF p_stake < 2500 OR p_stake > 10000000 THEN RAISE EXCEPTION 'BAD_AMOUNT'; END IF;
  PERFORM ensure_account_for(v_uid);
  UPDATE predictions SET status = 'lost', answered_at = now() WHERE user_id = v_uid AND status = 'open';
  SELECT * INTO v_q FROM questions q
   WHERE q.topic = p_topic AND q.retired_at IS NULL
     AND NOT EXISTS (SELECT 1 FROM predictions p WHERE p.user_id = v_uid AND p.question_id = q.id)
   ORDER BY random() LIMIT 1 FOR SHARE;
  IF NOT FOUND THEN RETURN NULL; END IF;
  v_mult := CASE v_q.difficulty WHEN 'easy' THEN 1.4 WHEN 'hard' THEN 2.2 ELSE 1.7 END;
  PERFORM wallet_move(v_uid, -p_stake, 'stake', v_q.topic);
  INSERT INTO predictions (user_id, question_id, topic, stake_cents, multiplier)
  VALUES (v_uid, v_q.id, v_q.topic, p_stake, v_mult) RETURNING id INTO v_id;
  RETURN jsonb_build_object('id', v_id, 'topic', v_q.topic, 'question', v_q.body, 'options', v_q.options,
    'difficulty', v_q.difficulty, 'multiplier', v_mult, 'stakeCents', p_stake, 'seconds', 20);
END $$;
