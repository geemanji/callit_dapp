import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ComponentType } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { Route } from "@/routes/sign-in";

const auth = vi.hoisted(() => ({
  resetPasswordForEmail: vi.fn(),
  onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
}));
const flow = vi.hoisted(() => ({ verify: vi.fn(), update: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth } }));
vi.mock("@/player/SiteChrome", () => ({ SiteFooter: () => null }));
vi.mock("@/player/LoadingPage", () => ({ LogoLoader: () => null }));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: object) => ({ options }),
  useNavigate: () => vi.fn(),
  Link: () => null,
}));
vi.mock("../../../mobile/lib/password-recovery", () => ({
  createRecovery: () => flow,
  recoveryPrompt: "Check your inbox",
  recoverySuccess: "Password updated",
}));
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

it("recovers a password, retries a rejected code and returns to sign-in", async () => {
  vi.stubEnv("VITE_APP_URL", "https://callit.example/app/");
  const Page = Route.options.component as ComponentType;
  auth.resetPasswordForEmail.mockResolvedValue({ error: null });
  flow.verify.mockRejectedValueOnce(new Error()).mockResolvedValue(undefined);
  flow.update.mockResolvedValue(undefined);
  render(<Page />);
  const enter = (label: string, value: string) =>
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  fireEvent.click(screen.getByText("Forgot password?"));
  enter("Email", "player@example.org");
  fireEvent.click(screen.getByText("Send reset code"));
  await screen.findByText("Check your inbox");
  expect(auth.resetPasswordForEmail).toHaveBeenCalledWith("player@example.org", {
    redirectTo: "https://callit.example/app/sign-in",
  });
  enter("Reset code", "123456");
  fireEvent.click(screen.getByText("Verify code"));
  await screen.findByText(/Check your code/);
  expect(flow.update).not.toHaveBeenCalled();
  enter("Reset code", "012345");
  fireEvent.click(screen.getByText("Verify code"));
  await screen.findByLabelText("New password");
  expect(flow.verify).toHaveBeenLastCalledWith("player@example.org", "012345");
  enter("New password", "new-secret");
  enter("Confirm password", "new-secret");
  fireEvent.click(screen.getByText("Update password"));
  await screen.findByText("Password updated");
  expect(flow.update).toHaveBeenCalledWith("new-secret", "new-secret");
  expect(screen.getByLabelText("Password")).toHaveValue("");
});
