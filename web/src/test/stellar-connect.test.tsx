import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { StellarPanel } from "@/components/StellarWallet";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

it("sends the extension access request in the click and allows retry if Varial is absent", async () => {
  vi.useFakeTimers();
  const post = vi.spyOn(window, "postMessage").mockImplementation(() => {});
  render(<StellarPanel />);
  expect(screen.getByText(/^(Testnet|Mainnet)$/)).toHaveAttribute("data-network");
  const button = screen.getByRole("button", { name: "Connect Varial" });
  fireEvent.click(button);
  expect(post).toHaveBeenCalledWith(
    expect.objectContaining({ source: "FREIGHTER_EXTERNAL_MSG_REQUEST", type: "REQUEST_ACCESS" }),
    window.location.origin,
  );
  expect(button).toBeDisabled();
  await act(async () => vi.advanceTimersByTimeAsync(2500));
  expect(screen.getByRole("status")).toHaveTextContent("Varial was not detected");
  expect(button).toBeEnabled();
});

vi.mock("@walletconnect/sign-client", () => ({
  default: {
    init: async () => ({
      session: { keys: [] },
      connect: async () => ({
        uri: "wc:pair@2?relay-protocol=irn&symKey=test",
        approval: () => new Promise(() => {}),
      }),
    }),
  },
}));

it("opens a Varial pairing link on mobile and allows retry after cancellation", async () => {
  vi.spyOn(navigator, "userAgent", "get").mockReturnValue("iPhone");
  vi.stubEnv("VITE_WALLETCONNECT_PROJECT_ID", "test");
  const original = HTMLDialogElement.prototype.showModal;
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  try {
    render(<StellarPanel />);
    const connect = screen.getByRole("button", { name: "Connect Varial" });
    fireEvent.click(connect);
    const link = await screen.findByRole("link", { name: "Open Varial" });
    expect(link).toHaveAttribute(
      "href",
      "freighterwallet://wc?uri=" + encodeURIComponent("wc:pair@2?relay-protocol=irn&symKey=test"),
    );
    fireEvent(screen.getByRole("dialog"), new Event("close"));
    await screen.findByText("Varial request cancelled.");
    expect(connect).toBeEnabled();
  } finally {
    HTMLDialogElement.prototype.showModal = original;
    vi.unstubAllEnvs();
  }
});
