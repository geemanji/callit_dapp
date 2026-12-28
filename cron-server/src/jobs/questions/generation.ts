import type { readModel } from "../../config.ts";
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

const batchSize = 10;
type Model = ReturnType<typeof readModel>;

function prepareMarkets(input: unknown, now = Date.now()) {
  const { markets } = z
    .object({ markets: z.array(z.unknown()).min(1).max(3) })
    .parse(input);
  const { upcoming, expired } = planMarkets(markets, undefined, now);
  if (
    expired ||
    upcoming.some((row) => Date.parse(row.closes_at) < now + 3600000)
  )
    throw Error("Markets need at least one hour before closing");
  return upcoming;
}

function prepareQuestions(input: unknown, topic: string) {
  z.enum(TOPIC_IDS).parse(topic);
  const questions = parseQuestions(input, batchSize);
  const unique = new Set(
    questions.map((q) => q.question.toLowerCase().replace(/\s+/g, " ")),
  );
  if (!questions.length || unique.size !== questions.length)
    throw Error("Invalid quiz batch");
  return questions.map(({ question, options, correctIndex, difficulty }) => ({
    topic,
    body: question,
    options,
    correct_index: correctIndex,
    difficulty,
  }));
}

function prompt(settings: Model, task: string) {
  const guide = readFileSync(
    new URL("../../../content-guide.md", import.meta.url),
    "utf8",
  );
  return complete(
    `${guide}\nUTC now ${new Date().toISOString()}. Return one JSON object. ${task}`,
    settings.apiKey,
    settings.model,
  );
}

export async function generateTopic(settings: Model, topic: string) {
  const input = await prompt(
    settings,
    `Write exactly ${batchSize} distinct factual evergreen quiz questions on ${topic} in a questions array. Each has question (8-240 chars), options (4 distinct strings up to 80 chars), correctIndex (zero based), difficulty (easy, medium or hard). Exactly one correct answer.`,
  );
  const calls = prepareQuestions(input, topic);
  if (calls.length !== batchSize) throw Error("Incomplete quiz batch");
  return calls;
}

export async function generateMarkets(settings: Model) {
  const input = await prompt(
    settings,
    `Write 2 objectively verifiable future predictions in a markets array using any topic from ${TOPIC_IDS.join(", ")}. Each has topic, question (8-200 chars including source and observation date/time UTC), options ["Yes","No"], closesAt (ISO UTC at least 6 hours from now and before the observation). Use recurring public observations within the next week. Never invent fixtures. No extra fields.`,
  );
  return prepareMarkets(input);
}

export async function generateBatch(settings: Model) {
  const calls = [];
  for (const topic of TOPIC_IDS)
    calls.push(...(await generateTopic(settings, topic)));
  return { calls, upcoming: await generateMarkets(settings) };
}

export function prepareBatch(input: unknown, topic: string, now = Date.now()) {
  return {
    calls: prepareQuestions(input, topic),
    upcoming: prepareMarkets(input, now),
  };
}
