import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { Transactions } from "@/player/transactions";

const history = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/useStellarWallet", () => ({
  useStellarSession: () => ({ wallet: { address: "smart", history } }),
}));
vi.mock("@/hooks/useWallet", () => ({ useWallet: () => ({ previewXlm: true }) }));
vi.mock("@/player/ui", () => ({ Status: () => null }));
vi.mock("@tanstack/react-router", () => ({ Link: () => null }));
vi.mock("@/hooks/useTransactions", () => ({
  useTransactions: () => {
    throw Error("Unexpected fiat activity request");
  },
  usePendingDeposits: () => {
    throw Error("Unexpected Paystack request");
  },
}));

afterEach(cleanup);
it("renders XLM stake and change receipts without exposing transaction hashes", async () => {
  const createdAt = "2026-12-28T12:00:00Z";
  history.mockResolvedValue([
    {
      id: "internal-change",
      kind: "change_pick",
      amountCents: "0",
      createdAt,
      note: "Pick changed · Who wins? · Away",
    },
    {
      id: "internal-stake",
      kind: "place_stake",
      amountCents: "-10000001",
      createdAt,
      note: "Prediction · Who wins? · Home",
    },
  ]);
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Transactions />
    </QueryClientProvider>,
  );
  const list = await screen.findByRole("list", { name: "Transaction history" });
  expect(list).toHaveTextContent("Pick changed · Who wins? · Away");
  expect(list).toHaveTextContent("0 XLM");
  expect(list).toHaveTextContent("-1.0000001 XLM");
  expect(list).not.toHaveTextContent("internal-");
});
