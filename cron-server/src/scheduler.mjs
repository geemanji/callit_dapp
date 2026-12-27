import cron from "node-cron";
import { createDatabase } from "./lib/supabase.ts";
import { publishBatch } from "./jobs/questions/publish.ts";
import { createStellarRelay } from "./jobs/stellar/relay.ts";
import { settleMarkets } from "./jobs/stellar/settle.mjs";

function schedule(name, expression, run) {
  if (!run) return null;
  if (!cron.validate(expression)) throw Error("Invalid schedule for " + name);
  return cron.createTask(
    expression,
    async () => {
      try {
        console.log(name, await run());
      } catch (error) {
        console.error(
          name + " failed",
          error instanceof Error ? error.name : "unknown",
        );
      }
    },
    { timezone: "UTC", noOverlap: true },
  );
}

export function createScheduler(env, seed = publishBatch) {
  const questions = env.CALLIT_GENERATION === "enabled";
  const stellar = env.STELLAR_SETTLEMENTS === "enabled";
  const db = questions || stellar ? createDatabase(env) : null;
  if (
    questions &&
    (!env.OPENROUTER_API_KEY?.trim() || !env.CALLIT_STAFF_ID?.trim())
  )
    throw Error(
      "Set OPENROUTER_API_KEY and CALLIT_STAFF_ID for question generation",
    );
  const generation = schedule(
    "Question generation",
    env.QUESTION_CRON_SCHEDULE || "17 */6 * * *",
    questions ? () => seed(env, db) : null,
  );
  let settlements = null;
  if (stellar) {
    try {
      const relay = createStellarRelay(env);
      settlements = schedule(
        "Stellar settlement",
        env.STELLAR_SETTLEMENT_SCHEDULE || "* * * * *",
        () => settleMarkets(db, relay),
      );
    } catch (error) {
      // Do not log SDK exceptions that might include configuration values.
      const message = error instanceof Error ? error.message : "";
      const fields = message.match(
        /STELLAR_(MARKET_SIGNING|SETTLEMENT_FEE)_SECRET/g,
      );
      console.error(
        "Stellar settlement paused.",
        fields
          ? "Invalid secret seeds: " + fields.join(", ")
          : "Check the Stellar configuration and schedule.",
      );
    }
  }
  const jobs = [generation, settlements].filter(Boolean);
  return {
    start: () => jobs.forEach((job) => job.start()),
    stop: () => jobs.forEach((job) => job.destroy()),
    status: () => ({
      enabled: questions,
      nextRun: generation?.getNextRun() ?? null,
      settlements: {
        enabled: Boolean(settlements),
        nextRun: settlements?.getNextRun() ?? null,
        ...(stellar && !settlements ? { error: "invalid_configuration" } : {}),
      },
    }),
  };
}
