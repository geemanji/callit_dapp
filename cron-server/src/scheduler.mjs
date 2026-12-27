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
    throw Error("Set OPENROUTER_API_KEY and CALLIT_STAFF_ID for question generation");
  const relay = stellar ? createStellarRelay(env) : null;
  const generation = schedule(
    "Question generation",
    env.QUESTION_CRON_SCHEDULE || "17 */6 * * *",
    questions ? () => seed(env, db) : null,
  );
  const settlements = schedule(
    "Stellar settlement",
    env.STELLAR_SETTLEMENT_SCHEDULE || "* * * * *",
    stellar ? () => settleMarkets(db, relay) : null,
  );
  const jobs = [generation, settlements].filter(Boolean);
  return {
    start: () => jobs.forEach((job) => job.start()),
    stop: () => jobs.forEach((job) => job.destroy()),
    status: () => ({
      enabled: questions,
      nextRun: generation?.getNextRun() ?? null,
      settlements: {
        enabled: stellar,
        nextRun: settlements?.getNextRun() ?? null,
      },
    }),
  };
}
