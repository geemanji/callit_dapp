import { createHash } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod/v4";
import { TOPIC_IDS } from "../src/lib/api-schemas/game.ts";
import { parseQuestions } from "../src/lib/questions.server.ts";
import type { Database } from "../src/integrations/supabase/types.ts";
import { planMarkets, publishMarkets } from "./seed-markets.ts";

export async function complete(prompt: string, token: string, model: string) {
  const response = await fetch("https://router.huggingface.co/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    signal: AbortSignal.timeout(60000),
    body: JSON.stringify({
      model,
      messages: [{ role: "user", content: prompt }],
      response_format: { type: "json_object" },
      max_tokens: 3000,
    }),
  });
  if (!response.ok) throw Error("Hugging Face returned HTTP " + response.status);
  return JSON.parse(
    z.string().parse((await response.json()).choices?.[0]?.message?.content),
  ) as unknown;
}

export function prepareBatch(input: unknown, topic: string, now = Date.now()) {
  z.enum(TOPIC_IDS).parse(topic);
  const { markets, questions } = z
    .object({
      markets: z.array(z.unknown()).min(1).max(3),
      questions: z.array(z.unknown()).min(1).max(8),
    })
    .parse(input);
  const { upcoming, expired } = planMarkets(markets, undefined, now);
  if (expired || upcoming.some((row) => Date.parse(row.closes_at) < now + 3600000))
    throw Error("Markets need at least one hour before closing");
  const calls = parseQuestions({ questions }, 8).map(
    ({ question, options, correctIndex, difficulty }) => {
      const id = createHash("sha256")
        .update("callit:quiz:" + question.toLowerCase().replace(/\s+/g, " "))
        .digest("hex")
        .slice(0, 32);
      return { id, topic, body: question, options, correct_index: correctIndex, difficulty };
    },
  );
  return { upcoming, calls };
}

async function main() {
  const {
    HF_TOKEN,
    HF_MODEL,
    SUPABASE_URL,
    SUPABASE_PROJECT_ID,
    SUPABASE_SERVICE_ROLE_KEY,
    CALLIT_STAFF_ID,
  } = process.env;
  if (!HF_TOKEN) throw Error("Missing HF_TOKEN");
  const now = new Date();
  const topic = TOPIC_IDS[Math.floor(now.getTime() / 21600000) % TOPIC_IDS.length]!;
  const input = await complete(
    `UTC now ${now.toISOString()}. Return one JSON object with arrays questions and markets.
Write 5 factual evergreen quiz questions on ${topic}. Each has question (8-240 chars), options (4 distinct strings up to 80 chars), correctIndex (zero based), difficulty (easy, medium or hard). Exactly one correct answer.
Write 2 objectively verifiable future predictions using any topic from ${TOPIC_IDS.join(", ")}. Each has topic, question (8-200 chars including source and observation date/time UTC), options ["Yes","No"], closesAt (ISO UTC at least 6 hours from now and before the observation). Use recurring public observations within the next week. Never invent fixtures. No extra fields.`,
    HF_TOKEN,
    HF_MODEL || "Qwen/Qwen2.5-72B-Instruct",
  );
  const { calls, upcoming } = prepareBatch(input, topic);
  if (!process.argv.includes("--apply")) {
    console.log(JSON.stringify({ calls, upcoming }, null, 2));
    return;
  }
  if (
    !SUPABASE_PROJECT_ID ||
    !SUPABASE_SERVICE_ROLE_KEY ||
    !SUPABASE_URL ||
    new URL(SUPABASE_URL).origin !== "https://" + SUPABASE_PROJECT_ID + ".supabase.co"
  )
    throw Error("Invalid Supabase configuration");
  const db = createClient<Database>(new URL(SUPABASE_URL).origin, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const inserted = await publishMarkets(db, z.uuid().parse(CALLIT_STAFF_ID), upcoming);
  const { error, data } = await db
    .from("questions")
    .upsert(calls, { onConflict: "id", ignoreDuplicates: true })
    .select("id");
  if (error) throw error;
  console.log("Published", inserted, "markets and", data.length, "quiz calls");
}
if (import.meta.main) await main();
