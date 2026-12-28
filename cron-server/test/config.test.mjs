import assert from "node:assert/strict";
import test from "node:test";
import {
  readDatabase,
  readModel,
  readPort,
  readQuestions,
  readSchedules,
} from "../src/config.ts";
import { createScheduler } from "../src/scheduler.mjs";

test("optional settings are trimmed and blank values use the documented defaults", () => {
  assert.equal(readPort({}), 3001);
  assert.equal(readPort({ PORT: " 0 " }), 0);
  assert.deepEqual(
    readModel({ OPENROUTER_API_KEY: " token ", OPENROUTER_MODEL: " " }),
    {
      apiKey: "token",
      model: "openai/gpt-4o-mini",
    },
  );
  assert.deepEqual(readSchedules({}), { questions: null, settlements: null });
  assert.deepEqual(
    readSchedules({
      CALLIT_GENERATION: " enabled ",
      QUESTION_CRON_SCHEDULE: " ",
      STELLAR_SETTLEMENTS: "enabled",
    }),
    { questions: "17 */6 * * *", settlements: "* * * * *" },
  );
});

test("invalid configuration errors do not contain supplied values", () => {
  for (const PORT of ["-1", "65536", "5.5", "invalid"]) {
    assert.throws(() => readPort({ PORT }), { message: "Invalid PORT" });
  }
  assert.throws(() => readQuestions({ CALLIT_STAFF_ID: "private" }), {
    message: "Invalid CALLIT_STAFF_ID",
  });
  assert.throws(
    () =>
      readDatabase({
        SUPABASE_URL: "private",
        SUPABASE_PROJECT_ID: "example",
        SUPABASE_SERVICE_ROLE_KEY: "private",
      }),
    { message: "Check SUPABASE_URL and SUPABASE_PROJECT_ID" },
  );
});

test("a bad question schedule is reported without requiring Stellar credentials", (t) => {
  t.mock.method(console, "error", () => {});
  const scheduler = createScheduler({
    CALLIT_GENERATION: "enabled",
    QUESTION_CRON_SCHEDULE: "bad",
    SUPABASE_URL: "https://example.supabase.co",
    SUPABASE_PROJECT_ID: "example",
    SUPABASE_SERVICE_ROLE_KEY: "mock",
  });
  t.after(scheduler.stop);
  assert.deepEqual(scheduler.status(), {
    enabled: false,
    nextRun: null,
    error: "invalid_configuration",
    settlements: { enabled: false, nextRun: null },
  });
});
