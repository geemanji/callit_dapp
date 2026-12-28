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
  const writes = { topics: [] };
  const batch = {
    markets: [
      {
        topic: "science",
        question: "Will the temperature exceed 20 C?",
        options: ["Yes", "No"],
        closesAt: new Date(Date.now() + 86400000).toISOString(),
      },
    ],
    questions: Array.from({ length: 10 }, (_, i) => ({
      question: "Which is a planet? " + i,
      options: ["Mars", "Sun", "Moon", "Io"],
      correctIndex: 0,
      difficulty: "easy",
    })),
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
    if (table === "refresh_quiz_topic") {
      assert.equal(rows.p_questions.length, 10);
      assert.ok(rows.p_questions.every((row) => row.topic === rows.p_topic));
      writes.topics.push(rows.p_topic);
      writes.questions = rows.p_questions[0];
      return Response.json(rows.p_questions.length);
    }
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
  assert.deepEqual(result, { markets: 1, calls: 100, failures: [] });
  assert.deepEqual(writes.topics, TOPIC_IDS);
  assert.equal(writes.markets.created_by, staff);
  assert.equal(
    writes.questions.options[writes.questions.correct_index],
    "Mars",
  );
});

test("invalid topics retain their bank and market failure cannot block quiz writes", async (t) => {
  t.mock.method(console, "error", () => {});
  const written = [];
  t.mock.method(globalThis, "fetch", async (_, init) => {
    const prompt = JSON.parse(init.body).messages[0].content;
    const questions = Array.from({ length: 10 }, (_, i) => ({
      question:
        "Which planet is red? " +
        (prompt.includes("on science in a questions") ? 0 : i),
      options: ["Mars", "Venus", "Mercury", "Earth"],
      correctIndex: 0,
      difficulty: "easy",
    }));
    if (prompt.includes("on music in a questions")) questions.pop();
    return Response.json({
      choices: [{ message: { content: JSON.stringify({ questions }) } }],
    });
  });
  const result = await publishBatch(
    { model: "mock", apiKey: "mock", staffId: "mock" },
    {
      async rpc(name, { p_topic }) {
        assert.equal(name, "refresh_quiz_topic");
        written.push(p_topic);
        if (p_topic === "tech") return { error: { code: "42501" } };
        return { data: p_topic === "history" ? 0 : 10 };
      },
    },
  );
  assert.deepEqual(
    written,
    TOPIC_IDS.filter((id) => !["music", "science"].includes(id)),
  );
  assert.equal(result.calls, 60);
  assert.equal(result.markets, 0);
  assert.deepEqual(result.failures, [
    "music: generation failed",
    "science: generation failed",
    "tech: refresh_quiz_topic 42501",
    "market publication failed",
  ]);
});
