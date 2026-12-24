// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { invitePlayer } from "@/lib/session-invite.server";

const rpc = vi.fn();
const send = vi.fn();
const input = { id: "ac9de031-5267-4b4b-b25d-bcb8dc6f4a95", email: "Friend@example.org" };
const session = {
  isCreator: true,
  status: "lobby",
  code: "ABC234",
  invites: ["friend@example.org"],
};
const invite = () =>
  invitePlayer({ input, supabase: { rpc } } as unknown as Parameters<typeof invitePlayer>[0]);

beforeEach(() => {
  vi.stubGlobal("fetch", send);
  rpc.mockResolvedValue({ data: session, error: null });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.resetAllMocks();
});

it("saves an in-app invitation without sending email", async () => {
  await expect(invite()).resolves.toEqual({ invited: true });
  expect(rpc).toHaveBeenNthCalledWith(1, "add_session_invite", {
    p_session: input.id,
    p_email: "friend@example.org",
  });
  expect(rpc).toHaveBeenCalledTimes(1);
  expect(send).not.toHaveBeenCalled();
});

it("accepts an existing invitation at capacity", async () => {
  rpc.mockResolvedValueOnce({ error: { message: "SESSION_FULL" } });
  await expect(invite()).resolves.toEqual({ invited: true });
  expect(send).not.toHaveBeenCalled();
});

it("preserves the error if the database denies the invitation", async () => {
  rpc.mockResolvedValueOnce({ error: { message: "NOT_FOUND" } });
  await expect(invite()).rejects.toMatchObject({ status: 404 });
  expect(send).not.toHaveBeenCalled();
});
