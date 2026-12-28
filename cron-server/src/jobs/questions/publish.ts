import type { readQuestions } from "../../config.ts";
import type { createDatabase } from "../../lib/supabase.ts";
import { generateBatch } from "./generation.ts";
import { publishMarkets } from "./markets.ts";

export async function publishBatch(
  settings: ReturnType<typeof readQuestions>,
  db: ReturnType<typeof createDatabase>,
) {
  const { staffId } = settings;
  const { calls, upcoming } = await generateBatch(settings);
  const inserted = await publishMarkets(db, staffId, upcoming);
  const { error, data } = await db
    .from("questions")
    .upsert(calls, { onConflict: "id", ignoreDuplicates: true })
    .select("id");
  if (error) throw error;
  return { markets: inserted, calls: data.length };
}
