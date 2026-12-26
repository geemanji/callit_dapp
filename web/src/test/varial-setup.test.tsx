import { StellarSession } from "@/components/StellarSession";
import { act } from "@testing-library/react";
let changeOwner: (event: string, session: { user: { id: string } }) => void;
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      onAuthStateChange: (cb: typeof changeOwner) => {
        changeOwner = cb;
        cb("INITIAL_SESSION", { user: { id: "player" } });
        return { data: { subscription: { unsubscribe: vi.fn() } } };
      },
    },
  },
}));
import { StrictMode } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { StellarPanel } from "@/components/StellarWallet";

const mocks = vi.hoisted(() => ({
  connectOwner: vi.fn(),
  provision: vi.fn(),
  pending: vi.fn(),
  ownerBalance: vi.fn(),
}));
vi.mock("@/integrations/stellar/appkit", () => mocks);
vi.mock("../../../mobile/lib/stellar-smart", () => ({
  provisionSmartAccount: mocks.provision,
  accountSigner: (address: string, owner: { address: string }) => ({
    address,
    source: owner.address,
  }),
}));
vi.mock("../../../mobile/lib/stellar", () => ({
  contractId: "test",
  network: "test network",
  StellarWallet: class {
    address: string;
    source: string;
    constructor(signer: { address: string; source?: string }) {
      this.address = signer.address;
      this.source = signer.source ?? signer.address;
    }
    pending = mocks.pending;
    async balance() {
      return 0n;
    }
    async walletBalance(address = this.address) {
      return address === "GOWNER" ? mocks.ownerBalance() : 0n;
    }
  },
}));
beforeEach(() => {
  mocks.ownerBalance.mockResolvedValue(12500000n);
  mocks.connectOwner.mockResolvedValue({ address: "GOWNER" });
  mocks.provision.mockResolvedValue("CSMART");
  mocks.pending.mockResolvedValue(null);
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  sessionStorage.removeItem("callit.varial.pending");
  localStorage.removeItem("callit.varial.welcome.player");
});
it("opens the smart account once after explicit AppKit approval", async () => {
  sessionStorage.setItem("callit.varial.pending", "player");
  render(
    <StrictMode>
      <StellarPanel setupOwner="player" />
    </StrictMode>,
  );
  fireEvent.click(screen.getByText("Connect Varial"));
  await screen.findByText("Account details");
  expect(screen.getByDisplayValue("CSMART").closest("details")).not.toHaveAttribute("open");
  expect(screen.queryByText(/prediction|stake amount|claim payout/i)).toBeNull();
  expect(mocks.connectOwner).toHaveBeenCalledTimes(1);
  expect(mocks.provision).toHaveBeenCalledTimes(1);
  expect(mocks.provision).toHaveBeenCalledWith(
    expect.objectContaining({ address: "GOWNER" }),
    undefined,
    true,
  );
  expect(await screen.findAllByText("0 XLM")).toHaveLength(2);
  expect(mocks.ownerBalance).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Refresh balance" }));
  await waitFor(() => expect(screen.getByLabelText("Transfer")).toBeEnabled());
  expect(mocks.ownerBalance).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("Account details"));
  expect(screen.queryByText("Switch to Varial")).toBeNull();
  expect(screen.queryByDisplayValue("GOWNER")).toBeNull();
  fireEvent.change(screen.getByLabelText("Transfer"), { target: { value: "topup" } });
  await screen.findByText(/Varial balance.*1.25 XLM/);
  expect(mocks.ownerBalance).toHaveBeenCalledTimes(1);
  fireEvent.change(screen.getByLabelText("Transfer"), { target: { value: "withdraw" } });
  expect(screen.queryByText(/Varial balance/)).toBeNull();
  expect(mocks.provision).toHaveBeenCalledTimes(1);
});
it("waits for permission and then starts setup directly on Connect Varial", async () => {
  sessionStorage.setItem("callit.varial.pending", "player");
  render(<StellarPanel setupOwner="player" />);
  await screen.findByText(/Connect Varial to create/);
  expect(mocks.provision).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("Connect Varial"));
  await screen.findByDisplayValue("CSMART");
  const transfer = screen.getByLabelText("Transfer");
  fireEvent.change(screen.getByLabelText("Amount in XLM"), { target: { value: "1" } });
  fireEvent.change(transfer, { target: { value: "return" } });
  expect(screen.getByLabelText("Amount in XLM")).toHaveValue("");
  expect(screen.getByRole("button", { name: "Return to Varial" })).toBeDisabled();
  expect(screen.queryByRole("button", { name: "Deposit XLM" })).toBeNull();
  expect(mocks.connectOwner).toHaveBeenCalledTimes(1);
});
it("never falls back to Varial after declined deployment and allows retry", async () => {
  mocks.provision.mockRejectedValueOnce(Error("Signature declined"));
  render(<StellarPanel />);
  fireEvent.click(screen.getByText("Connect Varial"));
  await screen.findByText(/Signature declined/);
  expect(screen.queryByText("Account details")).toBeNull();
  expect(mocks.ownerBalance).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("Connect Varial"));
  await screen.findByDisplayValue("CSMART");
});
it("does not deploy over a pending transaction", async () => {
  mocks.pending.mockResolvedValue("pending-hash");
  render(<StellarPanel />);
  fireEvent.click(screen.getByText("Connect Varial"));
  await screen.findByText("Check transaction");
  expect(mocks.provision).not.toHaveBeenCalled();
});

it("retains the smart account between routes and clears it when the player changes", async () => {
  const view = render(
    <StellarSession>
      <StellarPanel />
    </StellarSession>,
  );
  fireEvent.click(screen.getByText("Connect Varial"));
  await screen.findByDisplayValue("CSMART");
  view.rerender(
    <StellarSession>
      <div>Home</div>
    </StellarSession>,
  );
  view.rerender(
    <StellarSession>
      <StellarPanel />
    </StellarSession>,
  );
  expect(screen.getByDisplayValue("CSMART")).toBeInTheDocument();
  expect(mocks.connectOwner).toHaveBeenCalledTimes(1);
  act(() => changeOwner("SIGNED_IN", { user: { id: "other" } }));
  expect(screen.getByText("Connect Varial")).toBeInTheDocument();
});
