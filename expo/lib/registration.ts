import { supabase } from "../integrations/supabase/client";

// Bump when the terms shown on the registration screen change.
export const TERMS_VERSION = "1.0";

export async function registerWithTerms(email: string, password: string, accepted: boolean) {
  if (!accepted) throw new Error("Please confirm your age and accept the terms.");
  const { error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        terms_version: TERMS_VERSION,
        terms_accepted_at: new Date().toISOString(),
        age_18_plus_declared: true,
      },
    },
  });
  if (error) throw error;
}
