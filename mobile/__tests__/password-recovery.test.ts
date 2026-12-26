import { expect, it, vi } from "vitest";
import { createRecovery } from "../utils/password-recovery";

const auth = vi.hoisted(() => ({
  verifyOtp: vi.fn(),
  updateUser: vi.fn(),
  signOut: vi.fn(),
}));
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({ auth }) }));

it("requires a recovery session and matching passwords, then consumes the session", async () => {
  const flow = createRecovery("https://example.org", "public");
  auth.verifyOtp.mockResolvedValueOnce({
    data: { session: null },
    error: null,
  });
  await expect(flow.verify("a@example.org", "123456")).rejects.toThrow();
  await expect(flow.update("secret", "secret")).rejects.toThrow();
  auth.verifyOtp.mockResolvedValue({ data: { session: {} }, error: null });
  await flow.verify(" a@example.org ", " 012345 ");
  expect(auth.verifyOtp).toHaveBeenCalledWith({
    email: "a@example.org",
    token: "012345",
    type: "recovery",
  });
  await expect(flow.update("short", "short")).rejects.toThrow();
  await expect(flow.update("secret", "another")).rejects.toThrow();
  expect(auth.updateUser).not.toHaveBeenCalled();
  auth.updateUser.mockResolvedValue({ error: null });
  auth.signOut.mockResolvedValue({ error: null });
  await flow.update("secret", "secret");
  expect(auth.updateUser).toHaveBeenCalledWith({ password: "secret" });
  expect(auth.signOut).toHaveBeenCalledOnce();
  await expect(flow.update("secret", "secret")).rejects.toThrow();
});
