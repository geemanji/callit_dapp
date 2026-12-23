import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ComponentType } from "react";
import { Route } from "@/routes/admin";

const client = vi.hoisted(() => ({
  auth: {
    onAuthStateChange: vi.fn(),
    getSession: vi.fn(),
    signOut: vi.fn(),
    signInWithPassword: vi.fn(),
  },
  rpc: vi.fn(),
  from: vi.fn().mockReturnThis(),
  select: vi.fn().mockReturnThis(),
  order: vi.fn().mockResolvedValue({ data: [] }),
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: client }));
vi.mock("@/player/staff-markets", () => ({ StaffMarkets: () => null }));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function mount(signedIn = true, staff = false) {
  const session = { user: { id: "account" } };
  client.auth.onAuthStateChange.mockImplementation((listener) => {
    listener("INITIAL_SESSION", signedIn ? session : null);
    client.auth.signOut.mockImplementation(async () => {
      listener("SIGNED_OUT", null);
      return { error: null };
    });
    client.auth.signInWithPassword.mockImplementation(async () => {
      listener("SIGNED_IN", session);
      return { error: null };
    });
    return { data: { subscription: { unsubscribe: vi.fn() } } };
  });
  client.auth.getSession.mockResolvedValue({ data: { session } });
  client.rpc.mockResolvedValue({ data: { id: "account", isStaff: staff } });
  const Page = Route.options.component as ComponentType;
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Page />
    </QueryClientProvider>,
  );
}

it("clears a player session locally before showing staff sign in", async () => {
  mount();
  expect(await screen.findByText("Staff sign in")).toBeInTheDocument();
  expect(client.auth.signOut).toHaveBeenCalledWith({ scope: "local" });
  expect(client.from).not.toHaveBeenCalled();
});
it("clears player credentials entered on the staff form", async () => {
  mount(false);
  fireEvent.change(await screen.findByPlaceholderText("Email"), {
    target: { value: "player@example.org" },
  });
  fireEvent.change(screen.getByPlaceholderText("Password"), { target: { value: "example" } });
  fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
  expect(await screen.findByPlaceholderText("Password")).toHaveValue("");
  expect(screen.getByPlaceholderText("Email")).toHaveValue("");
  expect(client.auth.signOut).toHaveBeenCalledTimes(1);
});
it("keeps staff signed in", async () => {
  mount(true, true);
  expect(await screen.findByText("Feature flags")).toBeInTheDocument();
  expect(client.auth.signOut).not.toHaveBeenCalled();
});
it("does not sign out on a failed role lookup", async () => {
  client.rpc.mockResolvedValueOnce({ error: new Error("offline") });
  mount();
  expect(await screen.findByRole("alert")).toHaveTextContent("Could not check staff access");
  expect(client.auth.signOut).not.toHaveBeenCalled();
});
