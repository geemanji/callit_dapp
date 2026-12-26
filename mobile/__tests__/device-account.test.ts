// @vitest-environment node
import { afterEach, expect, it, vi } from "vitest";
import { setupDeviceAccount } from "../lib/device-account";

const store = vi.hoisted(() => new Map<string, string>());
const deploy = vi.hoisted(() => vi.fn(async () => "smart"));
vi.mock("expo-secure-store", () => ({
  getItemAsync: async (key: string) => store.get(key),
  setItemAsync: async (key: string, value: string) => store.set(key, value),
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 1,
}));
vi.mock("expo-crypto", () => ({
  getRandomBytesAsync: async () => new Uint8Array(32).fill(1),
}));
vi.mock("../utils/stellar-smart", () => ({ provisionSmartAccount: deploy }));
vi.mock("../utils/stellar-config", () => ({
  stellar: { name: "testnet", testnet: true },
}));

afterEach(() => {
  store.clear();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it("shares device setup between sign-in and Wallet and reuses the saved account", async () => {
  vi.useFakeTimers();
  const fund = vi.fn().mockResolvedValue({ ok: true });
  vi.stubGlobal("fetch", fund);
  const setup = Promise.all([setupDeviceAccount("player"), setupDeviceAccount("player")]);
  await vi.advanceTimersByTimeAsync(5000);
  expect(await setup).toEqual(["smart", "smart"]);
  expect(await setupDeviceAccount("player")).toBe("smart");
  expect(fund).toHaveBeenCalledTimes(1);
  expect(deploy).toHaveBeenCalledTimes(1);
});
