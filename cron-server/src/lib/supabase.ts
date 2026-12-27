import { createClient } from "@supabase/supabase-js";

export function createDatabase(env = process.env) {
  const { SUPABASE_PROJECT_ID, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = env;
  if (
    !SUPABASE_PROJECT_ID ||
    !SUPABASE_SERVICE_ROLE_KEY ||
    !SUPABASE_URL ||
    new URL(SUPABASE_URL).origin !==
      "https://" + SUPABASE_PROJECT_ID + ".supabase.co"
  )
    throw Error("Invalid Supabase configuration");
  return createClient(new URL(SUPABASE_URL).origin, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
