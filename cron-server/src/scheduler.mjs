import cron from "node-cron";
import {
  ConfigurationError,
  readDatabase,
  readQuestions,
  readSchedules,
  readStellar,
} from "./config.ts";
import { createDatabase } from "./lib/supabase.ts";
import { publishBatch } from "./jobs/questions/publish.ts";
import { createStellarRelay } from "./jobs/stellar/relay.ts";
import { settleMarkets } from "./jobs/stellar/settle.mjs";
import { settleNgnPredictions } from "./jobs/ngn/settle.mjs";

function schedule(name, expression, prepare) {
  if (!expression) return null;
  try {
    if (!cron.validate(expression))
      throw new ConfigurationError("Invalid cron schedule");
    const run = prepare();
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
  } catch (error) {
    console.error(
      name + " paused.",
      error instanceof ConfigurationError
        ? error.message
        : "Check job configuration.",
    );
    return null;
  }
}

function jobStatus(expression, job) {
  return {
    enabled: Boolean(job),
    nextRun: job?.getNextRun() ?? null,
    ...(expression && !job ? { error: "invalid_configuration" } : {}),
  };
}

export function createScheduler(env, seed = publishBatch) {
  const schedules = readSchedules(env);
  const db =
    schedules.questions || schedules.settlements || schedules.ngnSettlements
      ? createDatabase(readDatabase(env))
      : null;
  const generation = schedule(
    "Question generation",
    schedules.questions,
    () => {
      const settings = readQuestions(env);
      return () => seed(settings, db);
    },
  );
  const settlements = schedule(
    "Stellar settlement",
    schedules.settlements,
    () => {
      const relay = createStellarRelay(readStellar(env));
      return () => settleMarkets(db, relay);
    },
  );
  const ngnSettlements = schedule(
    "NGN prediction settlement",
    schedules.ngnSettlements,
    () => () => settleNgnPredictions(db),
  );
  const jobs = [generation, settlements, ngnSettlements].filter(Boolean);
  return {
    start: () => jobs.forEach((job) => job.start()),
    stop: () => jobs.forEach((job) => job.destroy()),
    status: () => ({
      ...jobStatus(schedules.questions, generation),
      settlements: jobStatus(schedules.settlements, settlements),
      ngnSettlements: jobStatus(schedules.ngnSettlements, ngnSettlements),
    }),
  };
}
