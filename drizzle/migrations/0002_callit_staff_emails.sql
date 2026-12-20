CREATE TABLE public.staff_emails (
  email text PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.staff_emails TO service_role;
ALTER TABLE public.staff_emails ENABLE ROW LEVEL SECURITY;
INSERT INTO public.staff_emails (email) VALUES ('callitdapp@gmail.com');

CREATE OR REPLACE FUNCTION public.ensure_account_for(p_user uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
BEGIN
  INSERT INTO profiles (id, display_name)
  VALUES (p_user, left(coalesce(nullif(split_part(v_email, '@', 1), ''), 'Player'), 24))
  ON CONFLICT DO NOTHING;
  INSERT INTO wallets (user_id) VALUES (p_user) ON CONFLICT DO NOTHING;
  -- Supabase Auth only issues a session once the address is confirmed, so the email in the token is the player's own.
  IF p_user = auth.uid() AND EXISTS (SELECT 1 FROM staff_emails WHERE email = v_email) THEN
    INSERT INTO user_roles (user_id, role) VALUES (p_user, 'staff') ON CONFLICT DO NOTHING;
  END IF;
END $$;
REVOKE EXECUTE ON FUNCTION public.ensure_account_for(uuid) FROM PUBLIC, anon, authenticated;