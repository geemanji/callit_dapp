import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import { startServer } from "../src/server.mjs";
import { Keypair } from "@stellar/stellar-sdk/base";

test("Stellar can run without question credentials", async (t) => {
  const server = startServer({
    PORT: "0",
    STELLAR_SETTLEMENTS: "enabled",
    STELLAR_SETTLEMENT_SCHEDULE: "0 0 1 1 *",
    STELLAR_MARKET_SIGNING_SECRET: Keypair.random().secret(),
    STELLAR_SETTLEMENT_FEE_SECRET: Keypair.random().secret(),
    VITE_STELLAR_NETWORK: "testnet",
    VITE_STELLAR_CONTRACT_ID:
      "CALHSMWRM7GTUWXHXY4TYTVY23O3FWBJKHAOQ4ZOW6SHAVIXWOY62RUQ",
    VITE_STELLAR_RPC_URL: "https://mock.example.org",
    SUPABASE_PROJECT_ID: "mock",
    SUPABASE_URL: "https://mock.supabase.co",
    SUPABASE_SERVICE_ROLE_KEY: "mock",
  });
  t.after(() => server.close());
  await once(server, "listening");
  const health = await fetch(
    "http://127.0.0.1:" + server.address().port + "/health",
  );
  const status = await health.json();
  assert.equal(status.enabled, false);
  assert.equal(status.settlements.enabled, true);
  assert.ok(Date.parse(status.settlements.nextRun) > Date.now());
});

test("disabled server exposes health and no trigger", async (t) => {
  const server = startServer({ PORT: "0" });
  t.after(() => server.close());
  await once(server, "listening");
  const base = "http://127.0.0.1:" + server.address().port;
  assert.deepEqual(await (await fetch(base + "/health")).json(), {
    enabled: false,
    nextRun: null,
    settlements: { enabled: false, nextRun: null },
  });
  for (const [method, path] of [
    ["POST", "/api/cron/questions"],
    ["GET", "/"],
    ["GET", "/preview"],
    ["POST", "/health"],
    ["OPTIONS", "/health"],
    ["HEAD", "/health"],
  ]) {
    assert.equal((await fetch(base + path, { method })).status, 404);
  }
});

test("cron seeds directly without a web API", { timeout: 7000 }, async (t) => {
  const { promise, resolve } = Promise.withResolvers();
  const server = startServer(
    {
      PORT: "0",
      CALLIT_GENERATION: "enabled",
      QUESTION_CRON_SCHEDULE: "* * * * * *",
      OPENROUTER_API_KEY: "mock",
      CALLIT_STAFF_ID: "mock",
      SUPABASE_PROJECT_ID: "mock",
      SUPABASE_URL: "https://mock.supabase.co",
      SUPABASE_SERVICE_ROLE_KEY: "mock",
    },
    async () => {
      resolve();
      return { markets: 2, calls: 5 };
    },
  );
  t.after(() => server.close());
  await promise;
});
