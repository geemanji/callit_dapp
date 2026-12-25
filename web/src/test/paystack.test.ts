import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { createHmac, webcrypto } from "node:crypto";
import {
  startPayment,
  confirmPayment,
  pendingPayments,
  webhook,
} from "@/integrations/paystack/paystack.server";

const db = vi.hoisted(() => ({
  auth: { admin: { getUserById: vi.fn() } },
  from: vi.fn().mockReturnThis(),
  select: vi.fn().mockReturnThis(),
  eq: vi.fn().mockReturnThis(),
  is: vi.fn().mockReturnThis(),
  order: vi.fn(),
  maybeSingle: vi.fn(),
  insert: vi.fn(),
  update: vi.fn().mockReturnThis(),
  upsert: vi.fn().mockResolvedValue({ error: null }),
  rpc: vi.fn(),
}));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: db }));
vi.mock("@/lib/api-route", () => ({
  apiError: (_code: number, message: string) => new Error(message),
}));
const payment = {
  domain: "test",
  amount: 50000,
  currency: "NGN",
  reference: "test-ref",
  status: "success",
};
beforeEach(() => {
  vi.stubEnv("PAYSTACK_WEBHOOK_SECRET", undefined);
  vi.stubEnv("PAYSTACK_SECRET_KEY", "sk_test_dummy");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "dummy");
  vi.stubEnv("VITE_APP_URL", "https://example.org");
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => Response.json({ status: true, data: payment })),
  );
  db.maybeSingle.mockResolvedValue({ data: { user_id: "player", amount_kobo: 50000 } });
  db.rpc.mockResolvedValue({ error: null });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});
it.each([
  ["https://example.org", "https://example.org/wallet"],
  ["http://localhost:8080", "http://localhost:5173/wallet"],
])("initializes checkout with a wallet callback for %s", async (origin, callback) => {
  vi.stubEnv("VITE_APP_URL", origin);
  db.auth.admin.getUserById.mockResolvedValue({ data: { user: { email: "player@example.org" } } });
  db.insert.mockResolvedValue({ error: null });
  vi.mocked(fetch).mockImplementationOnce(async (_url, init) => {
    const body = JSON.parse(String(init?.body));
    expect(body).toMatchObject({
      email: "player@example.org",
      amount: 50000,
      currency: "NGN",
      callback_url: callback,
    });
    return Response.json({
      status: true,
      data: { reference: body.reference, authorization_url: "https://checkout.paystack.com/test" },
    });
  });
  const request = new Request("http://localhost:5173/api/public/paystack", {
    headers: { Origin: "http://localhost:5173" },
  });
  expect(await startPayment("player", 50000, request)).toEqual({
    url: "https://checkout.paystack.com/test",
  });
  expect(db.insert).toHaveBeenCalledWith({
    user_id: "player",
    amount_kobo: 50000,
    reference: JSON.parse(String(vi.mocked(fetch).mock.calls[0]?.[1]?.body)).reference,
    domain: "test",
  });
});
it("lists only the signed-in player's uncredited deposits for this environment", async () => {
  db.order.mockResolvedValueOnce({ data: [] });
  expect(await pendingPayments("player")).toEqual({ deposits: [] });
  expect(db.eq).toHaveBeenCalledWith("user_id", "player");
  expect(db.eq).toHaveBeenCalledWith("domain", "test");
  expect(db.is).toHaveBeenCalledWith("credited_at", null);
});
it.each([{ currency: "USD" }, { amount: 100 }, { reference: "other" }, { domain: "live" }])(
  "rejects mismatched payment %j",
  async (changes) => {
    vi.mocked(fetch).mockResolvedValueOnce(
      Response.json({ status: true, data: { ...payment, ...changes } }),
    );
    await expect(confirmPayment(payment.reference, "player")).rejects.toThrow(/do not match/);
    expect(db.rpc).not.toHaveBeenCalled();
  },
);
it("checks ownership before verifying and skips settled deposits", async () => {
  await expect(confirmPayment(payment.reference, "other")).rejects.toThrow(/not found/);
  db.maybeSingle.mockResolvedValueOnce({ data: { user_id: "player", credited_at: "today" } });
  expect(await confirmPayment(payment.reference, "player")).toEqual({ credited: true });
  expect(fetch).not.toHaveBeenCalled();
  expect(db.rpc).not.toHaveBeenCalled();
});
it("credits a verified payment through the database function", async () => {
  expect(await confirmPayment(payment.reference, "player")).toEqual({ credited: true });
  expect(db.rpc).toHaveBeenCalledWith("credit_paystack", {
    p_reference: "test-ref",
    p_amount: 50000,
    p_domain: "test",
  });
});
it("verifies signed callbacks before crediting the saved deposit", async () => {
  vi.stubGlobal("crypto", webcrypto);
  const reference = "callit-" + crypto.randomUUID();
  const body = JSON.stringify({ event: "charge.success", data: { reference } });
  const signature = createHmac("sha512", "sk_test_dummy").update(body).digest("hex");
  vi.mocked(fetch).mockResolvedValueOnce(
    Response.json({ status: true, data: { ...payment, reference } }),
  );
  const send = (payload: string) =>
    webhook(
      new Request("https://example.org", {
        method: "POST",
        body: payload,
        headers: { "x-paystack-signature": signature },
      }),
    );
  expect((await send(body + " ")).status).toBe(401);
  expect(db.rpc).not.toHaveBeenCalled();
  expect((await send(body)).status).toBe(200);
  expect(db.rpc).toHaveBeenCalledTimes(1);
});
it("rejects unsigned webhooks", async () => {
  expect((await webhook(new Request("https://example.org", { method: "POST" }))).status).toBe(401);
  expect(db.rpc).not.toHaveBeenCalled();
});

function deliver(
  event: string,
  timestamp = Math.floor(Date.now() / 1000),
  signingKey = "whsec_dummy",
) {
  vi.stubGlobal("crypto", webcrypto);
  vi.stubEnv("PAYSTACK_WEBHOOK_SECRET", "whsec_dummy");
  const data = {
    ...payment,
    reference: "callit-00000000-0000-4000-8000-000000000001",
    transfer_code: "TRF_123",
  };
  const body = JSON.stringify({ event, data });
  const signature = createHmac("sha512", signingKey)
    .update(timestamp + "." + body)
    .digest("hex");
  return webhook(
    new Request("https://example.org/api/paystack-webhook", {
      method: "POST",
      body,
      headers: {
        "Paystack-Signature": `t=${timestamp},v1=whk_old:${"0".repeat(128)},v1=whk_new:${signature}`,
      },
    }),
  );
}
it("requires the configured signing secret and rejects fallback to the API key", async () => {
  expect((await deliver("charge.failed", undefined, "whsec_wrong")).status).toBe(401);
  const body = JSON.stringify({ event: "transfer.success", data: payment });
  const legacy = createHmac("sha512", "sk_test_dummy").update(body).digest("hex");
  for (const headers of [new Headers(), new Headers({ "x-paystack-signature": legacy })]) {
    const request = new Request("https://example.org", { method: "POST", body, headers });
    expect((await webhook(request)).status).toBe(401);
  }
  expect(db.from).not.toHaveBeenCalled();
  expect(db.rpc).not.toHaveBeenCalled();
});
it("marks only unsettled deposits failed", async () => {
  expect((await deliver("charge.failed")).status).toBe(200);
  expect(db.update).toHaveBeenCalledWith({ failed_at: expect.any(String) });
  expect(db.is).toHaveBeenCalledWith("credited_at", null);
  expect(db.rpc).not.toHaveBeenCalled();
});
it.each(["transfer.success", "transfer.failed", "transfer.reversed"])(
  "records %s idempotently without changing balances",
  async (event) => {
    for (let count = 0; count < 2; count++) expect((await deliver(event)).status).toBe(200);
    expect(db.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ domain: "test", event, transfer_code: "TRF_123" }),
      { onConflict: "domain,transfer_code,event", ignoreDuplicates: true },
    );
    expect(db.rpc).not.toHaveBeenCalled();
  },
);
it("rejects stale signed events and asks for redelivery on storage errors", async () => {
  expect((await deliver("transfer.failed", 1)).status).toBe(401);
  expect(db.upsert).not.toHaveBeenCalled();
  db.upsert.mockResolvedValueOnce({ error: { message: "offline" } });
  expect((await deliver("transfer.failed")).status).toBe(503);
});
