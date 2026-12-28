-- Keep existing and invite-only sessions out of discovery.
ALTER TABLE public.game_sessions ADD COLUMN is_public boolean NOT NULL DEFAULT false;

CREATE FUNCTION public.create_public_room(p_topic text, p_stake bigint, p_funding text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE room uuid;
BEGIN
  room := public.create_session(p_topic, p_stake, p_funding);
  UPDATE public.game_sessions SET is_public = true WHERE id = room AND creator_id = auth.uid();
  RETURN room;
END $$;

CREATE FUNCTION public.list_player_rooms() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.list_my_sessions() || jsonb_build_object('publicRooms', coalesce((
    SELECT jsonb_agg(public.peek_session(l.code)) FROM (
      SELECT s.code FROM public.game_sessions s
      WHERE s.is_public AND s.status = 'lobby'
        AND NOT EXISTS (SELECT 1 FROM public.session_players p
                        WHERE p.session_id = s.id AND p.user_id = auth.uid())
      ORDER BY s.created_at DESC LIMIT 50
    ) l
  ), '[]'::jsonb))
$$;

REVOKE EXECUTE ON FUNCTION public.create_public_room(text,bigint,text), public.list_player_rooms() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_public_room(text,bigint,text), public.list_player_rooms() TO authenticated, service_role;
