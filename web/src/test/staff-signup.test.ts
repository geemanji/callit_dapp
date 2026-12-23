import { afterEach, expect, it, vi } from "vitest";
import { registerStaff } from "@/lib/staff-signup.server";

const db = vi.hoisted(() => ({
  from: vi.fn().mockReturnThis(),
  select: vi.fn().mockReturnThis(),
  eq: vi.fn().mockReturnThis(),
  maybeSingle: vi.fn(),
  auth: { admin: { createUser: vi.fn() } },
}));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: db }));
afterEach(() => vi.clearAllMocks());
const email = "staff@example.org";
function register() {
  return registerStaff(
    new Request("https://example.org/api/staff-signup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: " STAFF@Example.org ", password: " supplied password " }),
    }),
  );
}
it("creates an unconfirmed user only for an allowlisted address", async () => {
  db.maybeSingle.mockResolvedValueOnce({ data: { email } });
  db.auth.admin.createUser.mockResolvedValueOnce({ error: null });
  expect((await register()).status).toBe(201);
  expect(db.from).toHaveBeenCalledWith("staff_emails");
  expect(db.eq).toHaveBeenCalledWith("email", email);
  expect(db.auth.admin.createUser).toHaveBeenCalledWith({
    email,
    password: " supplied password ",
    email_confirm: false,
  });
});
it("rejects a non-staff email without creating an account", async () => {
  db.maybeSingle.mockResolvedValueOnce({ data: null });
  expect((await register()).status).toBe(409);
  expect(db.auth.admin.createUser).not.toHaveBeenCalled();
});
it("does not reset an existing staff password", async () => {
  db.maybeSingle.mockResolvedValueOnce({ data: { email } });
  db.auth.admin.createUser.mockResolvedValueOnce({ error: { code: "email_exists" } });
  expect((await register()).status).toBe(409);
  expect(db.auth.admin.createUser).toHaveBeenCalledTimes(1);
});
