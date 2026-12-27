// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createHmac } from "node:crypto";
import { withdraw, reconcileTransfer, options } from "@/integrations/paystack/withdrawal.server";
import { webhook } from "@/integrations/paystack/paystack.server";
import { withdrawalAmount } from "@/utils/withdrawal";

const db = vi.hoisted(() => ({
  from: vi.fn().mockReturnThis(),
  select: vi.fn().mockReturnThis(),
  eq: vi.fn().mockReturnThis(),
  not: vi.fn().mockReturnThis(),
  order: vi.fn().mockReturnThis(),
  limit: vi.fn().mockReturnThis(),
  insert: vi.fn(),
  maybeSingle: vi.fn(),
  single: vi.fn(),
  rpc: vi.fn(),
  upsert: vi.fn(),
}));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: db }));
const send = vi.fn();
const reference = "wd-12345678-1234-4123-8123-123456789012";
const recipient_code = "RCP_1";
const row = { reference, recipient_code, amount_kobo: 50000, status: "pending" };
const transfer = {
  reference,
  amount: 50000,
  domain: "test",
  currency: "NGN",
  status: "success",
  transfer_code: "TRF_1",
  recipient: { recipient_code },
};
const confirm = { reference, amountCents: 50000 };
const ok = (data: unknown) => Response.json({ status: true, data });
beforeEach(() => {
  vi.stubGlobal("fetch", send);
  vi.stubEnv("PAYSTACK_SECRET_KEY", "sk_test_key");
  vi.stubEnv("PAYSTACK_WEBHOOK_SECRET", undefined);
  db.single.mockResolvedValue({ data: { balance_cents: 90000 } });
  db.maybeSingle.mockResolvedValue({ data: row });
  db.rpc.mockImplementation(async (name, params) => ({
    data: name.startsWith("reserve") ? { ...row, submit: true } : params.p_status,
  }));
  db.upsert.mockResolvedValue({ error: null });
  db.insert.mockResolvedValue({ error: null });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.clearAllMocks();
  vi.restoreAllMocks();
});
it("validates kobo amounts without rounding", () => {
  expect(withdrawalAmount("500.01")).toBe(50001);
  expect(withdrawalAmount("123.45")).toBe(12345);
  expect(withdrawalAmount("1000000.01")).toBe(100000001);
  expect(withdrawalAmount("10000000")).toBe(1000000000);
  for (const v of ["0", "-1", "500.009", "1e5", "9007199254740992"])
    expect(() => withdrawalAmount(v)).toThrow();
});
it.each([4999, 1000000001])(
  "rejects unsupported Paystack amounts before reservation (%i)",
  async (amountCents) => {
    await expect(withdraw("player", { reference, amountCents })).rejects.toThrow("Paystack");
    expect(db.rpc).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
  },
);
it("resolves the named recipient without debiting or persisting the bank number", async () => {
  const details = { account_number: "0123456789", bank_code: "044" };
  send
    .mockResolvedValueOnce(ok({ ...details, account_name: "Ada Test" }))
    .mockResolvedValueOnce(ok({ recipient_code, domain: "test", details }));
  const result = await withdraw("player", {
    amountCents: 50000,
    accountNumber: details.account_number,
    bankCode: "044",
  });
  expect(result).toMatchObject({ accountName: "Ada Test", status: "review" });
  expect(db.rpc).not.toHaveBeenCalled();
  expect(JSON.stringify(db.insert.mock.calls)).not.toContain(details.account_number);
});
it("submits one reviewed amount and verifies before success", async () => {
  send.mockResolvedValueOnce(ok({ status: "pending" })).mockResolvedValueOnce(ok(transfer));
  expect(await withdraw("player", confirm)).toMatchObject({ status: "success" });
  expect(JSON.parse(send.mock.calls[0]![1].body)).toMatchObject({
    reference,
    recipient: recipient_code,
    amount: 50000,
    currency: "NGN",
  });
  expect(db.rpc).toHaveBeenLastCalledWith(
    "settle_paystack_withdrawal",
    expect.objectContaining({ p_status: "success", p_code: "TRF_1" }),
  );
  db.rpc.mockResolvedValueOnce({ data: { ...row, submit: false } });
  await withdraw("player", confirm);
  expect(send).toHaveBeenCalledTimes(2);
});
it("does not send when reservation fails or an old client omits bank details", async () => {
  db.rpc.mockResolvedValueOnce({ error: { message: "INSUFFICIENT_FUNDS" } });
  await expect(withdraw("player", confirm)).rejects.toThrow("Insufficient");
  await expect(withdraw("player", { amountCents: 50000 })).rejects.toThrow("Select a bank");
  expect(send).not.toHaveBeenCalled();
});
it("keeps uncertain transfers pending", async () => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  send.mockRejectedValueOnce(new Error("timeout"));
  expect(await withdraw("player", confirm)).toMatchObject({ status: "pending" });
  expect(db.rpc).toHaveBeenCalledTimes(1);
});
it("returns the reservation on explicit rejection", async () => {
  send.mockResolvedValueOnce(
    Response.json({ status: false, code: "insufficient_balance" }, { status: 400 }),
  );
  expect(await withdraw("player", confirm)).toMatchObject({ status: "failed" });
});
it.each([
  { amount: 100 },
  { currency: "USD" },
  { domain: "live" },
  { recipient: { recipient_code: "RCP_other" } },
  { reference: "other" },
])("does not settle mismatched transfer %o", async (change) => {
  send.mockResolvedValueOnce(ok({ ...transfer, ...change }));
  expect(await reconcileTransfer(reference, "test")).toBeNull();
  expect(db.rpc).not.toHaveBeenCalled();
});
it("reconciles a signed reversal with the verified Paystack transfer", async () => {
  const data = { ...transfer, status: "reversed" };
  send.mockResolvedValueOnce(ok(data));
  const body = JSON.stringify({ event: "transfer.reversed", data });
  const signature = createHmac("sha512", "sk_test_key").update(body).digest("hex");
  const res = await webhook(
    new Request("https://example.org", {
      method: "POST",
      body,
      headers: { "x-paystack-signature": signature },
    }),
  );
  expect(res.status).toBe(200);
  expect(db.rpc).toHaveBeenCalledWith(
    "settle_paystack_withdrawal",
    expect.objectContaining({ p_status: "reversed" }),
  );
});
it("does not allow live withdrawals by enabling checkout alone", async () => {
  vi.stubEnv("PAYSTACK_SECRET_KEY", "sk_live_dummy");
  vi.stubEnv("PAYSTACK_LIVE_ENABLED", "true");
  vi.stubEnv("PAYSTACK_LIVE_WITHDRAWALS_ENABLED", "false");
  await expect(options("player")).rejects.toThrow("disabled");
});

it("keeps valid banks if a directory entry has missing details", async () => {
  db.maybeSingle.mockResolvedValueOnce({ data: null });
  send.mockResolvedValueOnce(
    ok([
      { code: null },
      { name: "Example", code: "044" },
      { name: "Offline", code: "123", supports_transfer: false },
    ]),
  );
  expect((await options("player")).banks).toEqual([{ name: "Example", code: "044" }]);
});
