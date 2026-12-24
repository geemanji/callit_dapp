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
  vi.stubEnv("RESEND_API_KEY", "test");
  vi.stubEnv("RESEND_FROM_EMAIL", "games@example.org");
  vi.stubEnv("VITE_APP_URL", "https://callit.example/app/");
  vi.stubGlobal("fetch", send);
  vi.spyOn(console, "warn").mockImplementation(() => {});
  rpc.mockResolvedValue({ data: session, error: null });
  send.mockImplementation(async () => Response.json({ id: "message" }));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  vi.resetAllMocks();
});

it("emails the saved lobby code and app link with a stable key for retries", async () => {
  await expect(invite()).resolves.toEqual({ invited: true });
  expect(rpc).toHaveBeenNthCalledWith(1, "add_session_invite", {
    p_session: input.id,
    p_email: "friend@example.org",
  });
  const [url, request] = send.mock.calls[0]!;
  expect(url).toBe("https://api.resend.com/emails");
  const message = JSON.parse(request.body);
  expect(message.to).toEqual(["friend@example.org"]);
  expect(message.text).toContain("ABC234");
  expect(message.text).toContain("https://callit.example/app/multiplayer");
  rpc.mockResolvedValueOnce({ error: { message: "SESSION_FULL" } });
  await invite();
  expect(request.headers["Idempotency-Key"]).toBeTruthy();
  expect(send.mock.calls[1]![1].headers["Idempotency-Key"]).toBe(
    request.headers["Idempotency-Key"],
  );
});

it("does not email anyone if the database denies the invitation", async () => {
  rpc.mockResolvedValueOnce({ error: { message: "NOT_FOUND" } });
  await expect(invite()).rejects.toMatchObject({ status: 404 });
  expect(send).not.toHaveBeenCalled();
});

it("reports a saved in-app invite when email configuration is missing", async () => {
  vi.stubEnv("RESEND_API_KEY", "");
  await expect(invite()).rejects.toThrow("Invite saved in Callit");
  expect(send).not.toHaveBeenCalled();
});

it("reports an unconfirmed email when the provider rejects it", async () => {
  send.mockResolvedValueOnce(new Response(null, { status: 403 }));
  await expect(invite()).rejects.toMatchObject({ status: 424 });
});
