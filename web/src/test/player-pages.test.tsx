import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ComponentType, ReactNode } from "react";
import { StellarSession } from "@/components/StellarSession";
import { Route as Login } from "@/routes/sign-in";
import { Route as Wallet } from "@/routes/wallet";
import { Route as Transactions } from "@/routes/transactions";
import { Route as Notifications } from "@/routes/notifications";
import { Route as Calls } from "@/routes/calls";
import { Route as Board } from "@/routes/leaderboard";
import { Route as Sessions } from "@/routes/multiplayer";
import { Route as Profile } from "@/routes/account";
import { Route as Terms } from "@/routes/terms";
import { Route as Home } from "@/routes/index";

const auth = vi.hoisted(() => ({ signedIn: true, navigate: vi.fn(), signup: vi.fn() }));
const stellarSubmit = vi.hoisted(() => vi.fn());
vi.mock("@/integrations/stellar/wallet", () => ({
  connectStakeWallet: async () => ({
    pending: async () => null,
    position: async () => null,
    balance: async () => 1234567n,
    walletBalance: async () => 98765432n,
    submit: stellarSubmit,
  }),
}));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: object) => ({ options }),
  useNavigate: () => auth.navigate,
  Link: ({ to, children }: { to: string; children: ReactNode }) => <a href={to}>{children}</a>,
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      onAuthStateChange: (
        listener: (event: string, session: { user: { id: string } } | null) => void,
      ) => {
        listener("INITIAL_SESSION", auth.signedIn ? { user: { id: "test" } } : null);
        return { data: { subscription: { unsubscribe: () => {} } } };
      },
      getSession: async () => ({ data: { session: { access_token: "mock" } } }),
      signUp: auth.signup,
    },
  },
}));
const responses: Record<string, unknown> = {
  assets: { assets: [] },
  paystack: { deposits: [] },
  verify: { credited: true },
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
it("returns a signed-in invite recipient to multiplayer with their code", async () => {
  window.history.replaceState(null, "", "/sign-in?invite=abc234");
  try {
    mount(Login.options.component);
    await waitFor(() =>
      expect(auth.navigate).toHaveBeenCalledWith({
        to: "/multiplayer",
        search: { invite: "ABC234" },
        replace: true,
      }),
    );
  } finally {
    window.history.replaceState(null, "", "/");
  }
});

function mount(component: unknown) {
  const Page = component as ComponentType;
  const fetcher = vi.fn(async (url: string, init: RequestInit) => {
    const path = url.split("?")[0]!.split("/").pop()!;
    let result = responses[path];
    if (path === "assets" && init.method === "POST") {
      const { assetId, path: operation } = JSON.parse(String(init.body));
      return Response.json({
        assetId,
        data:
          operation === "rounds" ? { rounds: [] } : { balanceUnits: "100000001", transactions: [] },
      });
    }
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
      <StellarSession>
        <Page />
      </StellarSession>
    </QueryClientProvider>,
  );
  return fetcher;
}
afterEach(() => {
  cleanup();
  sessionStorage.clear();
  responses["assets"] = { assets: [] };
  responses["paystack"] = { deposits: [] };
  responses["markets"] = { markets: [] };
  auth.signedIn = true;
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});
it("offers a single base stake deposit when the quiz wallet is short", async () => {
  const previous = responses["me"];
  responses["me"] = { balanceCents: 0 };
  const fetcher = mount(Calls.options.component);
  const fund = await screen.findByRole("button", { name: /Add ₦25.*Paystack/ });
  responses["me"] = previous;
  fetcher.mockResolvedValueOnce(Response.json({ error: "Checkout offline" }, { status: 503 }));
  fireEvent.click(fund);
  await screen.findByText("Checkout offline");
  expect(fetcher).toHaveBeenCalledWith(
    "/api/public/paystack",
    expect.objectContaining({ body: JSON.stringify({ amountCents: 2500 }) }),
  );
  expect(
    fetcher.mock.calls.some(([url, init]) => url.endsWith("/rounds") && init.method === "POST"),
  ).toBe(false);
});
it("opens the Stellar wallet from the Calls navbar without changing the game currency", async () => {
  mount(Calls.options.component);
  const xlm = await screen.findByRole("option", { name: "XLM" });
  fireEvent.change(screen.getByLabelText("Wallet asset"), {
    target: { value: xlm.getAttribute("value") },
  });
  expect(auth.navigate).toHaveBeenCalledWith({ to: "/wallet" });
  expect(screen.getByLabelText("Wallet asset")).toHaveValue("NGN");
  cleanup();
  mount(Wallet.options.component);
  expect(await screen.findByRole("button", { name: "Connect Varial" })).toBeEnabled();
  expect(screen.getByLabelText("Wallet asset")).toHaveValue("preview/xlm");
  fireEvent.change(screen.getByLabelText("Wallet asset"), { target: { value: "NGN" } });
  expect(await screen.findByText("Available balance")).toBeInTheDocument();
});
it("uses the same market form for XLM and NGN without crossing payment paths", async () => {
  const id = "d8d89046-213f-407a-b6d7-347a89e31865";
  responses["markets"] = {
    markets: [
      {
        id,
        topic: "Football",
        question: "Who wins?",
        status: "open",
        closesAt: "2099-01-01T00:00:00Z",
        poolCents: 10000,
        options: [{ label: "Home", poolCents: 10000, myStakeCents: 0 }],
      },
    ],
  };
  responses["stellar"] = { id, decision: 0xffffffff, closes: 4070908800, count: 2 };
  responses["stake"] = {};
  const fetcher = mount(Home.options.component);
  fireEvent.change(await screen.findByLabelText("Wallet asset"), {
    target: { value: "preview/xlm" },
  });
  expect(auth.navigate).not.toHaveBeenCalled();
  fireEvent.click(await screen.findByRole("button", { name: "Home" }));
  expect(screen.queryByText("Stake XLM")).toBeNull();
  expect(document.body.textContent).not.toContain("₦");
  fireEvent.change(screen.getByLabelText("Stake (XLM)"), { target: { value: "0.1234567" } });
  fireEvent.click(screen.getByRole("button", { name: "Back Home" }));
  await screen.findByText("XLM stake confirmed.");
  expect(await screen.findByText("9.8765432 XLM")).toBeInTheDocument();
  expect(stellarSubmit).toHaveBeenCalledWith(
    "place_stake",
    "0.1234567",
    {
      ...(responses["stellar"] as object),
      activityLabel: "Who wins? · Home",
    },
    0,
  );
  expect(fetcher.mock.calls.some(([url]) => url.endsWith("/stake"))).toBe(false);
  await waitFor(() => expect(screen.getByLabelText("Wallet asset")).toBeEnabled());
  fireEvent.change(screen.getByLabelText("Wallet asset"), { target: { value: "NGN" } });
  fireEvent.click(await screen.findByRole("button", { name: /Home.*pool/ }));
  expect(screen.queryByText("Stake XLM")).toBeNull();
  expect(screen.getByRole("spinbutton")).toHaveValue(25);
  fireEvent.click(screen.getByRole("button", { name: "Back Home" }));
  await screen.findByText("Call recorded.");
  expect(fetcher).toHaveBeenCalledWith(
    "/api/public/markets/" + id + "/stake",
    expect.objectContaining({ body: JSON.stringify({ optionIndex: 0, stakeCents: 2500 }) }),
  );
  expect(stellarSubmit).toHaveBeenCalledTimes(1);
});
it("links to personal notifications and keeps the XLM claim form off home", async () => {
  mount(Home.options.component);
  await screen.findByText("Live predictions");
  expect(screen.getByRole("link", { name: "Notifications" })).toHaveAttribute(
    "href",
    "/notifications",
  );
  expect(screen.queryByText("Claim an XLM payout or refund")).toBeNull();
  cleanup();
  const result = { status: "settled", closesAt: "2026-12-01T00:00:00Z", myPayoutCents: 500 };
  responses["markets"] = {
    markets: [
      { ...result, id: "1", question: "My prediction", options: [{ myStakeCents: 100 }] },
      { ...result, id: "2", question: "Other prediction", options: [{ myStakeCents: 0 }] },
    ],
  };
  mount(Notifications.options.component);
  expect(await screen.findByText("My prediction")).toBeInTheDocument();
  expect(screen.queryByText("Other prediction")).toBeNull();
});
it("previews XLM without presenting the naira balance or initiating a transfer", async () => {
  const fetcher = mount(Wallet.options.component);
  const selector = await screen.findByLabelText("Wallet asset");
  expect(screen.queryByRole("button", { name: "NGN" })).toBeNull();
  expect(screen.queryByRole("button", { name: "XLM" })).toBeNull();
  fireEvent.change(selector, { target: { value: "preview/xlm" } });
  expect(screen.getByRole("button", { name: "Connect Varial" })).toBeEnabled();
  expect(screen.queryByText("Claim an XLM payout or refund")).toBeNull();
  expect(screen.queryByRole("button", { name: "Deposit XLM" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Withdraw XLM" })).toBeNull();
  expect(screen.queryByText("₦123.45")).toBeNull();
  expect(fetcher.mock.calls.some(([, init]) => init.method === "POST")).toBe(false);
  fireEvent.change(screen.getByLabelText("Wallet asset"), { target: { value: "NGN" } });
  expect(await screen.findByText("Available balance")).toBeInTheDocument();
});
it("verifies the Paystack return without showing the transaction reference", async () => {
  const reference = "callit-00000000-0000-4000-8000-000000000002";
  window.history.replaceState(null, "", "/wallet?reference=" + reference + "&trxref=" + reference);
  const previous = responses["wallet"];
  responses["wallet"] = {
    balanceCents: 12345,
    transactions: [
      {
        id: reference,
        kind: "deposit",
        amountCents: 50000,
        note: "Paystack " + reference,
        createdAt: "2026-12-23T12:00:00Z",
      },
    ],
  };
  try {
    const fetcher = mount(Wallet.options.component);
    expect(await screen.findByText(/Payment confirmed/)).toBeInTheDocument();
    expect(screen.queryByText("Paystack deposit")).toBeNull();
    expect(fetcher.mock.calls.some(([url]) => url.endsWith("/wallet"))).toBe(false);
    cleanup();
    mount(Transactions.options.component);
    expect(await screen.findByText("Paystack deposit")).toBeInTheDocument();
    expect(document.body.textContent).not.toContain(reference);
    expect(window.location.search).toBe("");
    expect(fetcher).toHaveBeenCalledWith(
      "/api/public/paystack/verify",
      expect.objectContaining({ body: JSON.stringify({ reference }) }),
    );
  } finally {
    responses["wallet"] = previous;
    window.history.replaceState(null, "", "/");
  }
});
it("shows an empty history only after both the ledger and pending deposits load", async () => {
  mount(Transactions.options.component);
  expect(await screen.findByText("No transactions yet.")).toBeInTheDocument();
  expect(screen.getByText(/Your NGN deposits/)).toBeInTheDocument();
  expect(screen.queryByRole("list", { name: "Transaction history" })).toBeNull();
});
it("distinguishes credits and debits without changing their signed amounts", async () => {
  const previous = responses["wallet"];
  const createdAt = "2026-12-23T12:00:00Z";
  responses["wallet"] = {
    balanceCents: 12345,
    transactions: [
      { id: "credit", kind: "payout", amountCents: 25000, note: null, createdAt },
      { id: "debit", kind: "market_stake", amountCents: -5000, note: null, createdAt },
    ],
  };
  try {
    mount(Transactions.options.component);
    expect(await screen.findByText("Market stake")).toBeInTheDocument();
    expect(screen.getByText("-₦50.00")).toBeInTheDocument();
    expect(screen.getByText("+₦250.00")).toBeInTheDocument();
    expect(screen.queryByText("No transactions yet.")).toBeNull();
  } finally {
    responses["wallet"] = previous;
  }
});
it("shows pending deposits without manual retry controls", async () => {
  const reference = "callit-00000000-0000-4000-8000-000000000001";
  responses["paystack"] = {
    deposits: [{ reference, amount_kobo: 50000, created_at: "2026-12-23T12:00:00Z" }],
  };
  const fetcher = mount(Transactions.options.component);
  await screen.findByText("Pending deposits");
  expect(screen.queryByText("No transactions yet.")).toBeNull();
  expect(screen.queryByText(reference)).toBeNull();
  expect(screen.queryByRole("link", { name: /Refresh deposit/ })).toBeNull();
  expect(screen.queryByRole("button", { name: /Retry|Refresh|Check payment again/ })).toBeNull();
  expect(fetcher.mock.calls.some(([url]) => url.endsWith("/paystack/verify"))).toBe(false);
});
it("masks both balances and remembers the choice across pages", async () => {
  mount(Wallet.options.component);
  await screen.findByText("Available balance");
  fireEvent.click(screen.getByRole("button", { name: "Hide balance" }));
  expect(screen.queryAllByText("₦123.45")).toHaveLength(0);
  expect(screen.getAllByText("••••••")).toHaveLength(2);
  cleanup();
  mount(Home.options.component);
  await screen.findByText("Live predictions");
  expect(screen.queryAllByText("₦123.45")).toHaveLength(0);
  fireEvent.click(screen.getByRole("button", { name: "Show balance" }));
  expect(screen.getAllByText("₦123.45").length).toBeGreaterThan(0);
});
it("resets the stake to each currency's own minimum when switching wallets", async () => {
  responses["assets"] = {
    assets: [
      {
        id: "test:coin",
        symbol: "COIN",
        decimals: 8,
        balance: "100000001",
        minStake: "7",
        maxStake: "900000000",
      },
    ],
  };
  mount(Calls.options.component);
  expect(await screen.findByRole("spinbutton")).toHaveValue(25);
  await screen.findByRole("option", { name: /COIN/ });
  fireEvent.change(screen.getByLabelText("Wallet asset"), { target: { value: "test:coin" } });
  expect(await screen.findByDisplayValue("0.00000007")).toHaveAttribute("min", "0.00000007");
  fireEvent.change(screen.getByLabelText("Wallet asset"), { target: { value: "NGN" } });
  expect(await screen.findByRole("spinbutton")).toHaveValue(25);
});
it("switches wallets without relabelling or retaining the NGN balance", async () => {
  responses["assets"] = {
    assets: [
      {
        id: "test:coin",
        symbol: "COIN",
        decimals: 8,
        balance: "100000001",
        minStake: "1",
        maxStake: "900000000",
      },
    ],
  };
  mount(Wallet.options.component);
  await screen.findByText("Available balance");
  expect(screen.queryByText("My calls")).toBeNull();
  await screen.findByRole("option", { name: /COIN/ });
  fireEvent.change(screen.getByLabelText("Wallet asset"), { target: { value: "test:coin" } });
  expect(screen.getByLabelText("Wallet asset")).toHaveValue("test:coin");
  expect((await screen.findAllByText("1.00000001 COIN")).length).toBeGreaterThan(0);
  expect(screen.queryByText("₦123.45")).toBeNull();
  expect(screen.queryByText("Withdraw")).toBeNull();
  fireEvent.change(screen.getByLabelText("Wallet asset"), { target: { value: "NGN" } });
  expect((await screen.findAllByText("₦123.45")).length).toBeGreaterThan(0);
});
it("reviews a Nigerian bank account before confirming only the reviewed withdrawal", async () => {
  const fetcher = mount(Wallet.options.component);
  const reference = "wd-12345678-1234-4123-8123-123456789012";
  const options = { banks: [{ name: "Example Bank", code: "044" }], domain: "test", latest: null };
  const calls: object[] = [];
  fetcher.mockImplementation(async (url: string, init: RequestInit) => {
    if (!url.endsWith("/wallet/withdraw")) return Response.json(responses[url.split("/").pop()!]);
    if (init.method === "GET")
      return Response.json(
        calls.length < 2
          ? options
          : { ...options, latest: { reference, amountCents: 12345, status: "pending" } },
      );
    calls.push(JSON.parse(String(init.body)));
    return Response.json({
      reference,
      status: calls.length === 1 ? "review" : "pending",
      accountName: "Ada Test",
    });
  });
  fireEvent.click(await screen.findByRole("button", { name: "Withdraw" }));
  fireEvent.change(await screen.findByLabelText("Bank"), { target: { value: "Example Bank" } });
  fireEvent.change(screen.getByLabelText("Account number"), { target: { value: "0123456789" } });
  fireEvent.click(screen.getByRole("button", { name: "Withdraw all" }));
  expect(screen.getByLabelText(/Amount in naira/)).toHaveValue(123.45);
  fireEvent.click(screen.getByText("Review withdrawal"));
  await screen.findByText("Ada Test");
  expect(calls).toEqual([{ bankCode: "044", accountNumber: "0123456789", amountCents: 12345 }]);
  expect(screen.getByLabelText("Account number")).toBeDisabled();
  await waitFor(() => expect(screen.getByText("Confirm withdrawal")).toBeEnabled());
  fireEvent.click(screen.getByText("Confirm withdrawal"));
  await screen.findByText(/Funds are reserved/);
  expect(calls[1]).toEqual({ reference, amountCents: 12345 });
  expect(screen.queryByText("Confirm withdrawal")).toBeNull();
});

it.each([25, 5000])("sends the ₦%i preset deposit to Paystack in kobo", async (amount) => {
  const fetcher = mount(Wallet.options.component);
  fireEvent.click(await screen.findByRole("button", { name: "Add funds" }));
  fireEvent.click(screen.getByRole("button", { name: "₦" + amount.toLocaleString("en-NG") }));
  fetcher.mockResolvedValueOnce(Response.json({ error: "Checkout offline" }, { status: 503 }));
  fireEvent.click(screen.getByRole("button", { name: /Continue to Paystack/ }));
  expect(await screen.findByText("Checkout offline")).toBeInTheDocument();
  expect(fetcher).toHaveBeenCalledWith(
    "/api/public/paystack",
    expect.objectContaining({ body: JSON.stringify({ amountCents: amount * 100 }) }),
  );
});
it("redirects signed-out visitors before requesting player data", async () => {
  auth.signedIn = false;
  const fetcher = mount(Wallet.options.component);
  expect(auth.navigate).toHaveBeenCalledWith({ to: "/sign-in", replace: true });
  expect(fetcher).not.toHaveBeenCalled();
});
it("masks the password again when switching modes", () => {
  auth.signedIn = false;
  mount(Login.options.component);
  const password = screen.getByLabelText("Password");
  expect(password).toHaveAttribute("type", "password");
  fireEvent.change(password, { target: { value: "sample" } });
  fireEvent.click(screen.getByRole("button", { name: "Show password" }));
  expect(password).toHaveAttribute("type", "text");
  expect(password).toHaveValue("sample");
  fireEvent.click(screen.getByText(/New here/));
  const next = screen.getByLabelText("Password");
  expect(next).toHaveAttribute("type", "password");
  fireEvent.click(screen.getByRole("button", { name: "Show password" }));
  fireEvent.click(screen.getByRole("button", { name: "Hide password" }));
  expect(next).toHaveAttribute("type", "password");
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
it("opens the side menu and closes on Escape", async () => {
  mount(Wallet.options.component);
  fireEvent.click(await screen.findByRole("button", { name: /Open menu, current page Wallet/ }));
  const menu = await screen.findByRole("dialog", { name: "Main menu" });
  expect(screen.getByRole("link", { name: "Leaderboard" })).toHaveAttribute("href", "/leaderboard");
  fireEvent.keyDown(menu, { key: "Escape" });
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(screen.getByRole("link", { name: "Privacy policy" })).toHaveAttribute("href", "/privacy");
});
it("shows pool shares, stake and selection, and keeps expired predictions closed", async () => {
  const market = {
    topic: "Football",
    question: "Who wins the match?",
    status: "open",
    closesAt: "2099-01-01T00:00:00Z",
    poolCents: 40000,
    resultIndex: null,
    options: [
      { label: "Home", poolCents: 30000, myStakeCents: 10000 },
      { label: "Away", poolCents: 10000, myStakeCents: 0 },
    ],
  };
  responses["markets"] = {
    markets: [
      { ...market, id: "first" },
      {
        ...market,
        id: "second",
        question: "Previous match",
        closesAt: "2020-01-01T00:00:00Z",
        options: [{ label: "Draw", poolCents: 40000, myStakeCents: 0 }],
      },
    ],
  };
  mount(Home.options.component);
  const home = await screen.findByRole("button", { name: /Home.*Your stake.*75% of pool/ });
  expect(home).toHaveTextContent("1.27×");
  expect(home.querySelector(".market-fill")).toHaveStyle({ width: "75%" });
  expect(screen.getByText("3.80×")).toBeInTheDocument();
  expect(screen.getByText("25% of pool")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: /Draw/ })).toBeDisabled();
  expect(screen.getByText("closed")).toBeInTheDocument();
  fireEvent.click(home);
  expect(home).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByRole("button", { name: "Back Home" })).toBeInTheDocument();
  fireEvent.click(home);
  expect(screen.queryByRole("button", { name: "Back Home" })).toBeNull();
});

it("pages through live predictions and returns to the section heading", async () => {
  responses["markets"] = {
    markets: Array.from({ length: 7 }, (_, i) => ({
      id: String(i),
      question: `Prediction ${i + 1}`,
      topic: "Football",
      closesAt: "2099-01-01T00:00:00Z",
      status: "open",
      poolCents: 0,
      options: [
        { label: "Yes", poolCents: 0 },
        { label: "No", poolCents: 0 },
      ],
    })),
  };
  mount(Home.options.component);
  expect(await screen.findByText("Prediction 6")).toBeInTheDocument();
  expect(screen.queryByText(/% of pool/)).toBeNull();
  expect(screen.queryByText("Prediction 7")).toBeNull();
  const previous = screen.getByRole("button", { name: "Previous" });
  const next = screen.getByRole("button", { name: "Next" });
  expect(previous).toBeDisabled();
  fireEvent.click(next);
  expect(screen.getByText("Live predictions")).toHaveFocus();
  expect(screen.getByText("Page 2 of 2")).toBeInTheDocument();
  expect(screen.getByText("Prediction 7")).toBeInTheDocument();
  expect(screen.queryByText("Prediction 1")).toBeNull();
  expect(next).toBeDisabled();
  fireEvent.click(previous);
  expect(screen.getByText("Prediction 1")).toBeInTheDocument();
});

it("keeps live predictions on home without quiz or multiplayer shortcuts", async () => {
  mount(Home.options.component);
  expect(await screen.findByText("No markets available right now.")).toBeInTheDocument();
  expect(screen.queryByRole("navigation", { name: "Live predictions pagination" })).toBeNull();
  expect(screen.getByRole("heading", { name: "Live predictions" })).toBeInTheDocument();
  expect(screen.queryByRole("link", { name: /Make a call|Find a session/ })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: /Open menu/ }));
  expect(await screen.findByRole("link", { name: "Calls" })).toHaveAttribute("href", "/calls");
  expect(screen.getByRole("link", { name: "Multiplayer" })).toHaveAttribute("href", "/multiplayer");
});

it("renders the public support contact", () => {
  mount(Terms.options.component);
  expect(screen.getByRole("link", { name: /Contact support/ })).toHaveAttribute(
    "href",
    "mailto:callitdapp@gmail.com",
  );
});
it.each([
  [Wallet, "Available balance"],
  [Transactions, "Activity"],
  [Notifications, "No notifications yet"],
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
  const stake = await screen.findByRole("spinbutton");
  expect(stake).toHaveValue(25);
  expect(stake).toHaveAttribute("min", "25.00");
  fireEvent.change(stake, { target: { value: "100.25" } });
  expect(screen.queryByText("Live predictions")).toBeNull();
  expect(fetcher.mock.calls.some(([url]) => url.includes("/markets"))).toBe(false);
  fireEvent.click(screen.getByText("Make your call"));
  await waitFor(() => expect(screen.getByText(/Correct answer/)).toBeInTheDocument());
  const posts = fetcher.mock.calls.filter(([, init]) => init.method === "POST");
  expect(posts.map(([, init]) => JSON.parse(String(init.body)))).toEqual([
    { topic: "football", stakeCents: 10025 },
    { pickedIndex: null },
  ]);
});

it("joins a multiplayer invite, answers and shows the payout", async () => {
  responses["preview"] = {
    code: "ABCD",
    topic: "football",
    funding: "creator",
    stakeCents: 10000,
    hostName: "Ada",
    status: "lobby",
    joined: false,
    players: 2,
  };
  responses["join"] = { id: "room" };
  const room = {
    topic: "football",
    status: "live",
    questionCount: 1,
    potCents: 10000,
    question: { index: 0, question: "Pick a team", options: ["Red", "Blue"], secondsLeft: 20 },
    players: [{ name: "Sam", isMe: true, score: 0, payoutCents: 0 }],
  };
  responses["room"] = room;
  const fetcher = mount(Sessions.options.component);
  fireEvent.change(await screen.findByLabelText("Invite code"), { target: { value: "ABCD" } });
  fireEvent.click(screen.getByRole("button", { name: "Preview" }));
  await screen.findByText(/Free to join/);
  fireEvent.click(screen.getByRole("button", { name: "Join session" }));
  const option = await screen.findByRole("button", { name: "Blue" });
  responses["room"] = {
    ...room,
    status: "finished",
    question: null,
    players: [{ name: "Sam", isMe: true, score: 1, payoutCents: 10000 }],
  };
  fireEvent.click(option);
  expect(await screen.findByText(/You won/)).toBeInTheDocument();
  expect(screen.getByText("Final scores")).toBeInTheDocument();
  const answers = fetcher.mock.calls.filter(([url]) => url.endsWith("/room/answer"));
  expect(answers.map(([, init]) => JSON.parse(String(init.body)))).toEqual([
    { index: 0, pickedIndex: 1 },
  ]);
  fireEvent.click(screen.getByText("Back to sessions"));
  expect(await screen.findByText("Your sessions")).toBeInTheDocument();
});
