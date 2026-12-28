import type { readQuestions } from "../../config.ts";
import type { createDatabase } from "../../lib/supabase.ts";
import { generateTopic, generateMarkets } from "./generation.ts";
import { publishMarkets } from "./markets.ts";
import { TOPIC_IDS } from "./schemas.ts";

export async function publishBatch(
  settings: ReturnType<typeof readQuestions>,
  db: ReturnType<typeof createDatabase>,
) {
  let calls = 0;
  let markets = 0;
  const failures: string[] = [];
  for (const topic of TOPIC_IDS) {
    let stage = "generation";
    try {
      const rows = await generateTopic(settings, topic);
      stage = "refresh_quiz_topic";
      const { data, error } = await db.rpc(stage, {
        p_topic: topic,
        p_questions: rows,
      });
      if (error) {
        failures.push(`${topic}: ${stage} ${error.code || "failed"}`);
        continue;
      }
      // A retry after a successful refresh in the same UTC week is a no-op.
      if (data !== 0 && data !== rows.length) throw Error("Unconfirmed write");
      calls += data;
    } catch {
      failures.push(`${topic}: ${stage} failed`);
    }
  }
  try {
    markets = await publishMarkets(
      db,
      settings.staffId,
      await generateMarkets(settings),
    );
  } catch {
    failures.push("market publication failed");
  }
  if (failures.length) console.error("Question refresh failures", failures);
  return { markets, calls, failures };
}
