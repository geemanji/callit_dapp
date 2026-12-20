CREATE TABLE public.feature_flags (
  id          serial PRIMARY KEY,
  name        text UNIQUE NOT NULL,
  enabled     boolean NOT NULL DEFAULT false,
  description text,
  updated_at  timestamptz NOT NULL DEFAULT now(),
  updated_by  uuid REFERENCES auth.users(id)
);

GRANT ALL ON public.feature_flags TO service_role;
GRANT SELECT ON public.feature_flags TO authenticated;
GRANT USAGE ON SEQUENCE public.feature_flags_id_seq TO service_role;
ALTER TABLE public.feature_flags ENABLE ROW LEVEL SECURITY;

-- All authenticated users can read flags
CREATE POLICY "flags_read" ON public.feature_flags
  FOR SELECT TO authenticated USING (true);

-- Only staff can update flags
CREATE POLICY "flags_staff_update" ON public.feature_flags
  FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'staff'))
  WITH CHECK (EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'staff'));

-- Auto-update updated_at
CREATE OR REPLACE FUNCTION public.touch_feature_flag() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END $$;

CREATE TRIGGER feature_flags_updated_at
  BEFORE UPDATE ON public.feature_flags
  FOR EACH ROW EXECUTE FUNCTION public.touch_feature_flag();

-- Seed the sportsbook flag (off by default)
INSERT INTO public.feature_flags (name, enabled, description)
VALUES ('sportsbook', false, 'Hub88 sportsbook tab')
ON CONFLICT (name) DO NOTHING;
