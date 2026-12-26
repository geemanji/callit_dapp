import { supabase } from "../integrations/supabase/client";

import { TERMS_VERSION } from "../utils/terms";
export { TERMS_VERSION };

export async function registerWithTerms(email: string, password: string, accepted: boolean) {
  if (!accepted) throw new Error("Please confirm your age and accept the terms.");
  const { error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        setup_stellar: "device",
        terms_version: TERMS_VERSION,
        terms_accepted_at: new Date().toISOString(),
        age_18_plus_declared: true,
      },
    },
  });
  if (error) throw error;
}
