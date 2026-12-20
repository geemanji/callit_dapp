CREATE FUNCTION public.peek_session(p_code text) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_uid uuid := auth.uid(); v_out jsonb;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'NOT_SIGNED_IN'; END IF;
  SELECT jsonb_build_object('id', s.id, 'code', s.code, 'topic', s.topic, 'stakeCents', s.stake_cents, 'funding', s.funding,
           'status', s.status, 'hostName', coalesce(p.display_name, 'Player'),
           'players', (SELECT count(*) FROM session_players c WHERE c.session_id = s.id),
           'joined', EXISTS (SELECT 1 FROM session_players c WHERE c.session_id = s.id AND c.user_id = v_uid))
    INTO v_out
    FROM game_sessions s LEFT JOIN profiles p ON p.id = s.creator_id
   WHERE s.code = upper(trim(p_code));
  IF v_out IS NULL THEN RAISE EXCEPTION 'NOT_FOUND'; END IF;
  RETURN v_out;
END $$;
REVOKE EXECUTE ON FUNCTION public.peek_session(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.peek_session(text) TO authenticated, service_role;