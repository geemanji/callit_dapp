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
    resend: vi.fn(),
  },
  rpc: vi.fn(),
  from: vi.fn().mockReturnThis(),
  select: vi.fn().mockReturnThis(),
  order: vi.fn().mockResolvedValue({ data: [] }),
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: client }));
vi.mock("@/player/staff-markets", () => ({
  StaffMarkets: () => <input aria-label="Market question" />,
}));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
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
it("uses the entered credentials for a new staff account and requests email confirmation", async () => {
  mount(false);
  client.auth.signInWithPassword.mockResolvedValueOnce({ error: { code: "invalid_credentials" } });
  client.auth.resend.mockResolvedValueOnce({ error: null });
  const post = vi.fn().mockResolvedValue(new Response(null, { status: 201 }));
  vi.stubGlobal("fetch", post);
  fireEvent.change(await screen.findByPlaceholderText("Email"), {
    target: { value: "Staff@Example.org" },
  });
  fireEvent.change(screen.getByPlaceholderText("Password"), { target: { value: " pass word " } });
  fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
  expect(await screen.findByText(/Check your email/)).toBeInTheDocument();
  expect(post).toHaveBeenCalledWith(
    "/api/staff-signup",
    expect.objectContaining({
      method: "POST",
      body: JSON.stringify({ email: "staff@example.org", password: " pass word " }),
    }),
  );
  expect(client.auth.resend).toHaveBeenCalledWith({
    type: "signup",
    email: "staff@example.org",
    options: { emailRedirectTo: window.location.origin + "/admin" },
  });
  expect(screen.getByPlaceholderText("Password")).toHaveValue("");
  expect(client.rpc).not.toHaveBeenCalled();
});

it("does not register if sign-in is rate limited", async () => {
  mount(false);
  client.auth.signInWithPassword.mockResolvedValueOnce({
    error: { code: "over_request_rate_limit", message: "Try later" },
  });
  const post = vi.fn();
  vi.stubGlobal("fetch", post);
  fireEvent.change(await screen.findByPlaceholderText("Email"), {
    target: { value: "staff@example.org" },
  });
  fireEvent.change(screen.getByPlaceholderText("Password"), { target: { value: "password" } });
  fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Try later");
  expect(post).not.toHaveBeenCalled();
});

it("switches staff sections without losing the market draft and signs out locally", async () => {
  mount(true, true);
  const nav = await screen.findByRole("navigation", { name: "Admin navigation" });
  expect(nav).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Player home" })).toHaveAttribute("href", "/");
  const flags = screen.getByRole("tab", { name: "Flags" });
  const markets = screen.getByRole("tab", { name: "Markets" });
  expect(flags).toHaveAttribute("aria-selected", "true");
  fireEvent.mouseDown(markets, { button: 0 });
  expect(markets).toHaveAttribute("aria-selected", "true");
  fireEvent.change(screen.getByRole("textbox", { name: "Market question" }), {
    target: { value: "My draft" },
  });
  fireEvent.mouseDown(flags, { button: 0 });
  expect(screen.queryByRole("textbox", { name: "Market question" })).toBeNull();
  fireEvent.mouseDown(markets, { button: 0 });
  expect(screen.getByRole("textbox", { name: "Market question" })).toHaveValue("My draft");
  fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
  expect(await screen.findByText("Staff sign in")).toBeInTheDocument();
  expect(client.auth.signOut).toHaveBeenCalledWith({ scope: "local" });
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
