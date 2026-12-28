import { z } from "zod/v4";

type Env = Record<string, string | undefined>;

// Only messages constructed from known field names may be logged on startup.
export class ConfigurationError extends Error {}

function read(env: Env, key: string, fallback = "") {
  return env[key]?.trim() || fallback;
}

function required(env: Env, key: string) {
  const value = read(env, key);
  if (!value) throw new ConfigurationError("Missing " + key);
  return value;
}

export function readPort(env: Env = process.env) {
  const value = read(env, "PORT", "3001");
  if (!/^\d+$/.test(value) || Number(value) > 65535)
    throw new ConfigurationError("Invalid PORT");
  return Number(value);
}

export function readDatabase(env: Env = process.env) {
  const project = required(env, "SUPABASE_PROJECT_ID");
  const url = required(env, "SUPABASE_URL");
  const key = required(env, "SUPABASE_SERVICE_ROLE_KEY");
  if (
    !URL.canParse(url) ||
    new URL(url).origin !== "https://" + project + ".supabase.co"
  )
    throw new ConfigurationError("Check SUPABASE_URL and SUPABASE_PROJECT_ID");
  return { url: new URL(url).origin, key };
}

export function readModel(env: Env = process.env) {
  return {
    apiKey: required(env, "OPENROUTER_API_KEY"),
    model: read(env, "OPENROUTER_MODEL", "openai/gpt-4o-mini"),
  };
}

export function readQuestions(env: Env = process.env) {
  const staffId = required(env, "CALLIT_STAFF_ID");
  if (!z.uuid().safeParse(staffId).success)
    throw new ConfigurationError("Invalid CALLIT_STAFF_ID");
  return { ...readModel(env), staffId };
}

export function readStellar(env: Env = process.env) {
  return {
    authority: read(env, "STELLAR_MARKET_SIGNING_SECRET"),
    feeSecret: read(env, "STELLAR_SETTLEMENT_FEE_SECRET"),
    contractId: read(env, "VITE_STELLAR_CONTRACT_ID"),
    rpcUrl: read(env, "VITE_STELLAR_RPC_URL"),
    network: read(env, "VITE_STELLAR_NETWORK"),
  };
}

export function readSchedules(env: Env = process.env) {
  return {
    questions:
      read(env, "CALLIT_GENERATION") === "enabled"
        ? read(env, "QUESTION_CRON_SCHEDULE", "17 */6 * * *")
        : null,
    settlements:
      read(env, "STELLAR_SETTLEMENTS") === "enabled"
        ? read(env, "STELLAR_SETTLEMENT_SCHEDULE", "* * * * *")
        : null,
    ngnSettlements:
      read(env, "NGN_SETTLEMENTS") === "enabled"
        ? read(env, "NGN_SETTLEMENT_SCHEDULE", "* * * * *")
        : null,
  };
}
