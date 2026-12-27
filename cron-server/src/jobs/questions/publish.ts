import { z } from "zod/v4";
import { createDatabase } from "../../lib/supabase.ts";
import { generateBatch } from "./generation.ts";
import { publishMarkets } from "./markets.ts";

export async function publishBatch(
  env = process.env,
  db = createDatabase(env),
) {
  const staffId = z.uuid().parse(env["CALLIT_STAFF_ID"]);
  const { calls, upcoming } = await generateBatch(env);
  const inserted = await publishMarkets(db, staffId, upcoming);
  const { error, data } = await db
    .from("questions")
    .upsert(calls, { onConflict: "id", ignoreDuplicates: true })
    .select("id");
  if (error) throw error;
  return { markets: inserted, calls: data.length };
}
