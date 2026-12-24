import { beforeEach, describe, expect, it, vi } from "vitest";

import { registerWithTerms, TERMS_VERSION } from "../lib/registration";

const signUp = vi.hoisted(() => vi.fn());
vi.mock("../integrations/supabase/client", () => ({ supabase: { auth: { signUp } } }));

describe("registration consent", () => {
  beforeEach(() => {
    signUp.mockReset();
  });

  it("blocks registration without consent before contacting Supabase", async () => {
    await expect(registerWithTerms("player@example.org", "example", false)).rejects.toThrow(/age/);
    expect(signUp).not.toHaveBeenCalled();
  });

  it("includes the displayed version, age declaration and UTC time with signup", async () => {
    signUp.mockResolvedValue({ error: null });
    await registerWithTerms("player@example.org", "example", true);
    expect(signUp).toHaveBeenCalledWith({
      email: "player@example.org",
      password: "example",
      options: {
        data: {
          setup_stellar: "device",
          terms_version: TERMS_VERSION,
          age_18_plus_declared: true,
          terms_accepted_at: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T.*Z$/),
        },
      },
    });
  });

  it("propagates signup failure to the form", async () => {
    const error = new Error("Registration failed");
    signUp.mockResolvedValue({ error });
    await expect(registerWithTerms("player@example.org", "example", true)).rejects.toBe(error);
  });
});
