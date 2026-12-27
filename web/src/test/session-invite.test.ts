// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { invitePlayer } from "@/lib/session-invite.server";

const rpc = vi.fn();
const { send, createTransport } = vi.hoisted(() => ({
  send: vi.fn(),
  createTransport: vi.fn(),
}));
vi.mock("nodemailer", () => ({ default: { createTransport } }));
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
  vi.stubEnv("VITE_APP_URL", "https://callit.example");
  vi.stubEnv("SMTP_HOST", "smtp.example.org");
  vi.stubEnv("SMTP_PORT", "587");
  vi.stubEnv("SMTP_USER", "mailer");
  vi.stubEnv("SMTP_PASS", "test-only");
  vi.stubEnv("SMTP_FROM", "Callit <invite@example.org>");
  createTransport.mockReturnValue({ sendMail: send });
  rpc.mockResolvedValue({ data: session, error: null });
  send.mockResolvedValue({ accepted: ["friend@example.org"] });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetAllMocks();
});

it("saves the normalized address before sending the code and sign-in link over SMTP", async () => {
  await expect(invite()).resolves.toEqual({ invited: true, emailSent: true });
  expect(rpc).toHaveBeenCalledWith("add_session_invite", {
    p_session: input.id,
    p_email: "friend@example.org",
  });
  expect(send).toHaveBeenCalledWith({
    from: "Callit <invite@example.org>",
    to: "friend@example.org",
    subject: expect.stringContaining(session.code),
    text: expect.stringContaining("https://callit.example/sign-in?invite=ABC234"),
  });
  expect(rpc).toHaveBeenCalledBefore(send);
});

it("keeps the invitation on SMTP rejection and network errors", async () => {
  send.mockResolvedValueOnce({ accepted: [] }).mockRejectedValueOnce(new Error());
  for (let attempt = 0; attempt < 2; attempt++) {
    await expect(invite()).resolves.toEqual({ invited: true, emailSent: false });
  }
});

it.each([{ isCreator: false }, { status: "live" }, { invites: [] }, { code: "invalid" }])(
  "checks lobby state before sending %j",
  async (changes) => {
    rpc
      .mockResolvedValueOnce({ error: null })
      .mockResolvedValueOnce({ data: { ...session, ...changes } });
    await expect(invite()).resolves.toEqual({ invited: true, emailSent: false });
    expect(send).not.toHaveBeenCalled();
  },
);

it("allows retries at capacity only for saved recipients", async () => {
  const full = { error: { message: "SESSION_FULL" } };
  rpc.mockResolvedValueOnce(full);
  await expect(invite()).resolves.toEqual({ invited: true, emailSent: true });
  rpc.mockResolvedValueOnce(full).mockResolvedValueOnce({ data: { ...session, invites: [] } });
  await expect(invite()).rejects.toMatchObject({ status: 409 });
  expect(send).toHaveBeenCalledTimes(1);
});

it("does not send if the database denies the invitation", async () => {
  rpc.mockResolvedValueOnce({ error: { message: "NOT_FOUND" } });
  await expect(invite()).rejects.toMatchObject({ status: 404 });
  expect(send).not.toHaveBeenCalled();
});
