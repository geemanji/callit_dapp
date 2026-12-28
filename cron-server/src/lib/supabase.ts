import { createClient } from "@supabase/supabase-js";
import type { readDatabase } from "../config.ts";

export function createDatabase({ url, key }: ReturnType<typeof readDatabase>) {
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
