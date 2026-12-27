import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

import { z } from "zod/v4";
import { TOPIC_IDS, parseQuestions } from "./schemas.ts";
import { planMarkets } from "./markets.ts";

export async function complete(prompt: string, token: string, model: string) {
  const response = await fetch(
    "https://openrouter.ai/api/v1/chat/completions",
    {
      method: "POST",
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
      },
      signal: AbortSignal.timeout(60000),
      body: JSON.stringify({
        model,
        messages: [{ role: "user", content: prompt }],
        response_format: { type: "json_object" },
        max_tokens: 3000,
      }),
    },
  );
  if (!response.ok) {
    throw Error("OpenRouter returned HTTP " + response.status);
  }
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
  if (
    expired ||
    upcoming.some((row) => Date.parse(row.closes_at) < now + 3600000)
  )
    throw Error("Markets need at least one hour before closing");
  const calls = parseQuestions({ questions }, 8).map(
    ({ question, options, correctIndex, difficulty }) => {
      const id = createHash("sha256")
        .update("callit:quiz:" + question.toLowerCase().replace(/\s+/g, " "))
        .digest("hex")
        .slice(0, 32);
      return {
        id,
        topic,
        body: question,
        options,
        correct_index: correctIndex,
        difficulty,
      };
    },
  );
  return { upcoming, calls };
}

export async function generateBatch(env = process.env) {
  const apiKey = env["OPENROUTER_API_KEY"]?.trim();
  const model = env["OPENROUTER_MODEL"]?.trim() || "openai/gpt-4o-mini";
  if (!apiKey) throw Error("Missing OPENROUTER_API_KEY");
  const now = new Date();
  const topic =
    TOPIC_IDS[Math.floor(now.getTime() / 21600000) % TOPIC_IDS.length]!;
  const input = await complete(
    `${readFileSync(new URL("../../../content-guide.md", import.meta.url), "utf8")}

UTC now ${now.toISOString()}. Return one JSON object with arrays questions and markets.
Write 5 factual evergreen quiz questions on ${topic}. Each has question (8-240 chars), options (4 distinct strings up to 80 chars), correctIndex (zero based), difficulty (easy, medium or hard). Exactly one correct answer.
Write 2 objectively verifiable future predictions using any topic from ${TOPIC_IDS.join(", ")}. Each has topic, question (8-200 chars including source and observation date/time UTC), options ["Yes","No"], closesAt (ISO UTC at least 6 hours from now and before the observation). Use recurring public observations within the next week. Never invent fixtures. No extra fields.`,
    apiKey,
    model,
  );
  const { calls, upcoming } = prepareBatch(input, topic);
  return { calls, upcoming };
}
