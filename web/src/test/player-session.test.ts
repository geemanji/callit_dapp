import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { request } from "@/player/client";
import { checkSessionError, gameError } from "@/lib/game.server";

const auth = vi.hoisted(() => ({ getSession: vi.fn(), refreshSession: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth } }));
const api = vi.fn();
const session = (access_token: string, id = "player") => ({
  data: { session: { access_token, user: { id } } },
});

beforeEach(() => {
  vi.stubGlobal("fetch", api);
  auth.getSession.mockResolvedValue(session("old"));
  auth.refreshSession.mockResolvedValue(session("fresh"));
  api.mockImplementation(async (_, options) =>
    options.headers.Authorization === "Bearer fresh"
      ? Response.json({ ok: true })
      : Response.json({ error: "Expired" }, { status: 401 }),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

it("reports expired database JWTs as authentication failures for profile and asset requests", () => {
  for (const check of [gameError, checkSessionError]) {
    expect(() => check({ code: "PGRST303", message: "JWT expired" })).toThrow(
      expect.objectContaining({ status: 401 }),
    );
  }
  expect(() => checkSessionError({ code: "PGRST202" })).not.toThrow();
});

it("refreshes once for simultaneous wallet and profile reads", async () => {
  await Promise.all([
    request("me"),
    request("assets"),
    request("assets", { method: "GET", path: "me" }),
  ]);
  expect(auth.refreshSession).toHaveBeenCalledTimes(1);
  expect(api).toHaveBeenCalledTimes(6);
});

it("never replays a stake", async () => {
  await expect(request("sessions", { stakeCents: 100 })).rejects.toThrow("Check the result");
  expect(api).toHaveBeenCalledTimes(1);
});

it("stops after one refresh when the API rejects the new token", async () => {
  api.mockImplementation(async () => Response.json({}, { status: 401 }));
  await expect(request("me")).rejects.toThrow("Sign in again");
  expect(api).toHaveBeenCalledTimes(2);
});

it("does not replay a request under a different player", async () => {
  auth.refreshSession.mockResolvedValue(session("fresh", "different"));
  await expect(request("assets")).rejects.toThrow("Sign in again");
  expect(api).toHaveBeenCalledTimes(1);
});
