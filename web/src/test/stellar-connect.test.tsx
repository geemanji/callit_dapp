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
