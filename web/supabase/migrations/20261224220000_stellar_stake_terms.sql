-- Return only database-owned terms. Never sign client-supplied deadlines or results.
CREATE FUNCTION public.stellar_stake_terms(p_market uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object('count',jsonb_array_length(options),
    'closes',floor(extract(epoch from closes_at))::bigint,
    'status',status,'winner',CASE WHEN settled_at >= closes_at THEN result_index END)
  FROM public.markets WHERE id=p_market AND auth.uid() IS NOT NULL
$$;
REVOKE EXECUTE ON FUNCTION public.stellar_stake_terms(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.stellar_stake_terms(uuid) TO authenticated;
