import assert from "node:assert/strict";
import test from "node:test";
import { settleMarkets } from "../src/jobs/stellar/settle.mjs";
import { createStellarRelay } from "../src/jobs/stellar/relay.ts";

test("requires separate fee and signing keys before accessing Stellar", () => {
  assert.throws(
    () =>
      createStellarRelay({
        STELLAR_MARKET_SIGNING_SECRET: "same",
        STELLAR_SETTLEMENT_FEE_SECRET: "same",
      }),
    /separate/,
  );
});

test("skips unclaimed markets, completes finished ones and defers RPC errors", async () => {
  const writes = [];
  const db = {
    from: () => db,
    eq: () => db,
    is: () => db,
    lte: () => db,
    order: () => db,
    limit: (limit) => {
      assert.equal(limit, 20);
      return {
        data: ["locked", "done", "failed", "more"].map((market_id) => ({
          market_id,
          next_attempt: "old",
        })),
      };
    },
    update: (row) => {
      writes.push(row);
      return db;
    },
    select: (fields) =>
      fields === "*" ? db : { data: writes.length === 1 ? [] : [{}] },
  };
  const calls = [];
  const result = await settleMarkets(db, async ({ market_id }) => {
    calls.push(market_id);
    if (market_id === "failed") throw Error("offline");
    return market_id === "done";
  });
  assert.deepEqual(calls, ["done", "failed", "more"]);
  assert.deepEqual(result, { completed: 1, deferred: 1, continued: 1 });
  assert.ok(writes[2].completed_at);
  assert.ok(Date.parse(writes[3].next_attempt) > Date.now() + 290000);
  assert.ok(Date.parse(writes[5].next_attempt) <= Date.now());
});
