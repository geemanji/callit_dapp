import { afterEach, expect, it, vi } from "vitest";
import { listStaffTransactions, verifyStaffDeposit } from "@/lib/staff-transactions.server";

const { db, confirmPayment } = vi.hoisted(() => ({
  db: {
    from: vi.fn().mockReturnThis(),
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    is: vi.fn().mockReturnThis(),
    order: vi.fn().mockReturnThis(),
    range: vi.fn(),
    in: vi.fn(),
  },
  confirmPayment: vi.fn(),
}));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: db }));
vi.mock("@/integrations/paystack/paystack.server", () => ({
  confirmPayment,
  paymentDomain: () => "test",
}));
vi.mock("@/lib/api-route", () => ({
  apiError: (_status: number, message: string) => new Error(message),
}));
const rpc = vi.fn();
const session = { supabase: { rpc }, userId: "staff-id" } as unknown as Parameters<
  typeof listStaffTransactions
>[0];
afterEach(() => {
  vi.clearAllMocks();
});

it.each([{ data: false }, { error: new Error("unavailable") }])(
  "blocks access when staff cannot be confirmed",
  async (result) => {
    rpc.mockResolvedValue(result);
    await expect(listStaffTransactions(session, "ledger", 0)).rejects.toThrow(
      "Staff access required",
    );
    await expect(verifyStaffDeposit(session, "ref")).rejects.toThrow("Staff access required");
    expect(db.from).not.toHaveBeenCalled();
    expect(confirmPayment).not.toHaveBeenCalled();
  },
);
it("limits pending results to uncredited deposits in the active Paystack environment", async () => {
  rpc.mockResolvedValue({ data: true });
  db.range.mockResolvedValueOnce({
    data: [{ reference: "ref", user_id: "player", amount_kobo: 50000, created_at: "now" }],
  });
  db.in.mockResolvedValueOnce({ data: [{ id: "player", display_name: "Ada" }] });
  const result = await listStaffTransactions(session, "pending", 0);
  expect(rpc).toHaveBeenCalledWith("has_role", { _user_id: "staff-id", _role: "staff" });
  expect(db.eq).toHaveBeenCalledWith("domain", "test");
  expect(db.is).toHaveBeenCalledWith("credited_at", null);
  expect(result.rows[0]).toMatchObject({ player: "Ada", reference: "ref", amountKobo: 50000 });
  await verifyStaffDeposit(session, "ref");
  expect(confirmPayment).toHaveBeenCalledWith("ref");
});
it("returns a page of withdrawals with negative amounts preserved", async () => {
  rpc.mockResolvedValue({ data: true });
  db.range.mockResolvedValueOnce({
    data: Array.from({ length: 21 }, (_, i) => ({
      id: String(i),
      user_id: "player",
      amount_cents: -50000,
      kind: "withdrawal",
      created_at: "now",
    })),
  });
  db.in.mockResolvedValueOnce({ data: [] });
  const result = await listStaffTransactions(session, "withdrawal", 1);
  expect(db.eq).toHaveBeenCalledWith("kind", "withdrawal");
  expect(db.range).toHaveBeenCalledWith(20, 40);
  expect(result.hasMore).toBe(true);
  expect(result.rows).toHaveLength(20);
  expect(result.rows[0]).toMatchObject({ amountKobo: -50000, reference: null });
});
