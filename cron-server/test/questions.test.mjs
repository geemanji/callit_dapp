import { readDatabase, readModel, readQuestions } from "../src/config.ts";
import { createDatabase } from "../src/lib/supabase.ts";
import assert from "node:assert/strict";
import test from "node:test";
import { publishBatch } from "../src/jobs/questions/publish.ts";
import { TOPIC_IDS } from "../src/jobs/questions/schemas.ts";
import { generateBatch } from "../src/jobs/questions/generation.ts";

test("preview requires a key and uses the configured OpenRouter model", async (t) => {
  assert.throws(() => readModel({}), /Missing OPENROUTER_API_KEY/);
  t.mock.method(globalThis, "fetch", async (_, init) => {
    assert.equal(JSON.parse(init.body).model, "custom/model");
    return new Response(null, { status: 429 });
  });
  await assert.rejects(
    generateBatch(
      readModel({
        OPENROUTER_API_KEY: "mock",
        OPENROUTER_MODEL: "custom/model",
      }),
    ),
    /OpenRouter returned HTTP 429/,
  );
});

test("publishes the generated market and quiz to Supabase", async (t) => {
  const staff = "11111111-1111-4111-8111-111111111111";
  const writes = {};
  const batch = {
    markets: [
      {
        topic: "science",
        question: "Will the temperature exceed 20 C?",
        options: ["Yes", "No"],
        closesAt: new Date(Date.now() + 86400000).toISOString(),
      },
    ],
    questions: [
      {
        question: "Which is a planet?",
        options: ["Mars", "Sun", "Moon", "Io"],
        correctIndex: 0,
        difficulty: "easy",
      },
    ],
  };
  t.mock.method(globalThis, "fetch", async (input, init) => {
    const url = new URL(input);
    if (url.hostname === "openrouter.ai") {
      assert.equal(url.href, "https://openrouter.ai/api/v1/chat/completions");
      assert.equal(init.method, "POST");
      assert.equal(init.headers.Authorization, "Bearer mock");
      const body = JSON.parse(init.body);
      assert.equal(body.model, "openai/gpt-4o-mini");
      assert.deepEqual(body.response_format, { type: "json_object" });
      const prompt = body.messages[0].content;
      assert.match(prompt, /Callit is a quiz and prediction game/);
      for (const id of TOPIC_IDS) assert.ok(prompt.includes("| " + id + " |"));
      return Response.json({
        choices: [{ message: { content: JSON.stringify(batch) } }],
      });
    }
    assert.equal(url.hostname, "mock.supabase.co");
    const table = url.pathname.split("/").at(-1);
    if (table === "user_roles") return Response.json([{ user_id: staff }]);
    if (init.method === "GET") return Response.json([]);
    const rows = JSON.parse(init.body);
    writes[table] = rows[0];
    return Response.json(rows.map(({ id }) => ({ id })));
  });
  const env = {
    OPENROUTER_API_KEY: "mock",
    CALLIT_STAFF_ID: staff,
    SUPABASE_PROJECT_ID: "mock",
    SUPABASE_URL: "https://mock.supabase.co",
    SUPABASE_SERVICE_ROLE_KEY: "mock",
  };
  const result = await publishBatch(
    readQuestions(env),
    createDatabase(readDatabase(env)),
  );
  assert.deepEqual(result, { markets: 1, calls: 1 });
  assert.equal(writes.markets.created_by, staff);
  assert.equal(
    writes.questions.options[writes.questions.correct_index],
    "Mars",
  );
});
