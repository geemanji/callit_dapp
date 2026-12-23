import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ComponentType, ReactNode } from "react";
import { Route as Login } from "@/routes/sign-in";
import { Route as Wallet } from "@/routes/wallet";
import { Route as Calls } from "@/routes/calls";
import { Route as Board } from "@/routes/leaderboard";
import { Route as Sessions } from "@/routes/multiplayer";
import { Route as Profile } from "@/routes/account";
import { Route as Terms } from "@/routes/terms";
import { Route as Home } from "@/routes/index";

const auth = vi.hoisted(() => ({ signedIn: true, navigate: vi.fn(), signup: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: object) => ({ options }),
  useNavigate: () => auth.navigate,
  Link: ({ to, children }: { to: string; children: ReactNode }) => <a href={to}>{children}</a>,
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      onAuthStateChange: (listener: Function) => {
        listener("INITIAL_SESSION", auth.signedIn ? { user: { id: "test" } } : null);
        return { data: { subscription: { unsubscribe: () => {} } } };
      },
      getSession: async () => ({ data: { session: { access_token: "mock" } } }),
      signUp: auth.signup,
    },
  },
}));
const responses: Record<string, unknown> = {
  me: {
    email: "player@example.org",
    displayName: "Ada",
    balanceCents: 12345,
    topicCatalog: [],
    topics: [],
    played: 0,
    wonCents: 0,
  },
  wallet: { balanceCents: 12345, transactions: [] },
  rounds: { rounds: [] },
  features: { flags: {} },
  markets: { markets: [] },
  sessions: { sessions: [], invites: [] },
  leaderboard: {
    entries: [{ name: "Ada", isMe: true, rank: 1, wonCents: 20000, played: 2, correct: 1 }],
  },
};
function mount(component: unknown) {
  const Page = component as ComponentType;
  const fetcher = vi.fn(async (url: string, init: RequestInit) => {
    const path = url.split("?")[0]!.split("/").pop()!;
    let result = responses[path];
    if (path === "rounds" && init.method === "POST")
      result = {
        id: "quiz",
        seconds: 0,
        options: ["A", "B"],
        question: "Pick one",
        stakeCents: 10000,
      };
    if (path === "answer") result = { correctIndex: 1, status: "lost", payoutCents: 0 };
    return Response.json(result);
  });
  vi.stubGlobal("fetch", fetcher);
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Page />
    </QueryClientProvider>,
  );
  return fetcher;
}
afterEach(() => {
  cleanup();
  auth.signedIn = true;
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});
it("redirects signed-out visitors before requesting player data", async () => {
  auth.signedIn = false;
  const fetcher = mount(Wallet.options.component);
  expect(auth.navigate).toHaveBeenCalledWith({ to: "/sign-in", replace: true });
  expect(fetcher).not.toHaveBeenCalled();
});
it("requires consent before registration and starts unchecked", () => {
  auth.signedIn = false;
  mount(Login.options.component);
  fireEvent.click(screen.getByText(/New here/));
  const submit = screen.getByRole("button", { name: "Create account" });
  expect(submit).toBeDisabled();
  fireEvent.click(screen.getByRole("checkbox", { name: /at least 18/ }));
  expect(submit).toBeEnabled();
  expect(screen.getByRole("link", { name: "Terms and Conditions" })).toHaveAttribute(
    "href",
    "/terms",
  );
});
it("renders the public support contact", () => {
  mount(Terms.options.component);
  expect(screen.getByRole("link", { name: /Contact support/ })).toHaveAttribute(
    "href",
    "mailto:callit_dapp@gmail.com",
  );
});
it.each([
  [Wallet, "My calls"],
  [Sessions, "Your sessions"],
  [Home, "Live predictions"],
  [Profile, "Lifetime stats"],
  [Board, "Weekly"],
] as const)("renders the authenticated page %#", async (route, label) => {
  mount(route.options.component);
  expect(await screen.findByText(label)).toBeInTheDocument();
  expect(screen.getAllByText("₦123.45").length).toBeGreaterThan(0);
});
it("sends kobo and submits a timeout once", async () => {
  const fetcher = mount(Calls.options.component);
  fireEvent.change(await screen.findByRole("spinbutton"), { target: { value: "100.25" } });
  fireEvent.click(screen.getByText("Make your call"));
  await waitFor(() => expect(screen.getByText(/Correct answer/)).toBeInTheDocument());
  const posts = fetcher.mock.calls.filter(([, init]) => init.method === "POST");
  expect(posts.map(([, init]) => JSON.parse(String(init.body)))).toEqual([
    { topic: "football", stakeCents: 10025 },
    { pickedIndex: null },
  ]);
});
