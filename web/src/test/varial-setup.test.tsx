import { StrictMode } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { StellarPanel } from "@/components/StellarWallet";

const mocks = vi.hoisted(() => ({
  getAddress: vi.fn(),
  requestAccess: vi.fn(),
  getNetwork: vi.fn(),
  isConnected: vi.fn(),
  provision: vi.fn(),
  pending: vi.fn(),
  ownerBalance: vi.fn(),
}));
vi.mock("@stellar/varial-sdk", () => ({ default: mocks }));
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
  mocks.isConnected.mockResolvedValue({ isConnected: true });
  mocks.getNetwork.mockResolvedValue({ networkPassphrase: "test network" });
  mocks.getAddress.mockResolvedValue({ address: "GOWNER" });
  mocks.requestAccess.mockResolvedValue({ address: "GOWNER" });
  mocks.provision.mockResolvedValue("CSMART");
  mocks.pending.mockResolvedValue(null);
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  sessionStorage.removeItem("callit.varial.pending");
  localStorage.removeItem("callit.varial.welcome.player");
});
it("opens the smart account once after signup when Varial already has permission", async () => {
  sessionStorage.setItem("callit.varial.pending", "player");
  render(
    <StrictMode>
      <StellarPanel setupOwner="player" />
    </StrictMode>,
  );
  await screen.findByText("CSMART");
  expect(mocks.requestAccess).not.toHaveBeenCalled();
  expect(mocks.provision).toHaveBeenCalledTimes(1);
  expect(mocks.provision).toHaveBeenCalledWith(expect.objectContaining({ address: "GOWNER" }));
  await screen.findByText(/Varial wallet 1\.25/);
  expect(screen.getByText(/Smart account 0/)).toBeInTheDocument();
  mocks.ownerBalance.mockResolvedValue(25000000n);
  fireEvent.click(screen.getByText("Refresh balance"));
  await screen.findByText(/Varial wallet 2\.5/);
  fireEvent.click(screen.getByText("Switch to Varial"));
  await screen.findByText("Open smart account");
  expect(screen.getAllByText("GOWNER")).toHaveLength(1);
  expect(mocks.ownerBalance).toHaveBeenCalledTimes(3);
  expect(mocks.provision).toHaveBeenCalledTimes(1);
});
it("waits for permission and then starts setup directly on Connect Varial", async () => {
  sessionStorage.setItem("callit.varial.pending", "player");
  mocks.getAddress.mockResolvedValueOnce({ address: "" });
  render(<StellarPanel setupOwner="player" />);
  await screen.findByText(/Connect Varial to create/);
  expect(mocks.provision).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("Connect Varial"));
  await screen.findByText("CSMART");
  expect(mocks.requestAccess).toHaveBeenCalledTimes(1);
});
it("keeps Varial available after declining deployment and lets the user retry", async () => {
  mocks.provision.mockRejectedValueOnce(Error("Signature declined"));
  render(<StellarPanel />);
  fireEvent.click(screen.getByText("Connect Varial"));
  await screen.findByText(/Signature declined/);
  await waitFor(() => expect(screen.getByText("Open smart account")).toBeEnabled());
  fireEvent.click(screen.getByText("Open smart account"));
  await screen.findByText("CSMART");
});
it("does not deploy over a pending transaction", async () => {
  mocks.pending.mockResolvedValue("pending-hash");
  render(<StellarPanel />);
  fireEvent.click(screen.getByText("Connect Varial"));
  await screen.findByText("Check transaction");
  expect(mocks.provision).not.toHaveBeenCalled();
});
