import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { stellar } from "../../../mobile/lib/stellar-config";
import type { Signer } from "../../../mobile/lib/stellar";

const chain = stellar.testnet ? "stellar:testnet" : "stellar:pubnet";
function session(network = chain) {
  return {
    topic: "test",
    expiry: Date.now() / 1000 + 300,
    namespaces: { stellar: { accounts: [network + ":GOWNER"], methods: ["stellar_signXDR"] } },
  };
}
const mocks = vi.hoisted(() => ({
  init: vi.fn(),
  create: vi.fn(),
  open: vi.fn(),
  close: vi.fn(),
  resetWalletConnectUri: vi.fn(),
  subscribeState: vi.fn(),
  on: vi.fn(),
  off: vi.fn(),
  connect: vi.fn(),
  disconnect: vi.fn(),
  request: vi.fn(),
  session: undefined as ReturnType<typeof session> | undefined,
}));
vi.mock("@reown/appkit/core", () => ({ createAppKit: mocks.create }));
vi.mock("@reown/appkit/networks", () => ({ mainnet: { id: 1 } }));
vi.mock("@walletconnect/universal-provider", () => ({ UniversalProvider: { init: mocks.init } }));
const tx = { toXDR: () => "unsigned" } as Parameters<Signer["sign"]>[0];
beforeEach(() => {
  vi.stubEnv("VITE_WALLETCONNECT_PROJECT_ID", "test");
  mocks.init.mockResolvedValue(mocks);
  mocks.create.mockReturnValue(mocks);
  mocks.subscribeState.mockReturnValue(vi.fn());
  mocks.open.mockResolvedValue(undefined);
  mocks.connect.mockImplementation(async () => {
    mocks.on.mock.calls[0]![1]("wc:pair");
    return (mocks.session = session());
  });
});
afterEach(() => {
  mocks.session = undefined;
  vi.resetModules();
  vi.resetAllMocks();
  vi.unstubAllEnvs();
});
it("features Varial in AppKit and signs only on the configured Stellar chain", async () => {
  const { connectOwner, disconnectOwner } = await import("@/integrations/stellar/appkit");
  const owner = await connectOwner(() => true);
  expect(mocks.create).toHaveBeenCalledWith(
    expect.objectContaining({
      manualWCControl: true,
      universalProvider: mocks,
      networks: [{ id: 1 }],
      featuredWalletIds: ["997a355c8f682468706a76cff1b004a7115f505fb962dac54b6e9b442dd1c380"],
    }),
  );
  expect(mocks.connect).toHaveBeenCalledWith({
    namespaces: { stellar: { chains: [chain], methods: ["stellar_signXDR"], events: [] } },
  });
  expect(mocks.open).toHaveBeenCalledWith({ uri: "wc:pair", view: "Connect" });
  expect(mocks.off).toHaveBeenCalledWith("display_uri", mocks.on.mock.calls[0]![1]);
  mocks.request.mockResolvedValue({ signedXDR: "signed" });
  expect(await owner.sign(tx)).toBe("signed");
  expect(mocks.request).toHaveBeenCalledWith(
    { method: "stellar_signXDR", params: { xdr: "unsigned" } },
    chain,
  );
  mocks.session!.topic = "other";
  await expect(owner.sign(tx)).rejects.toThrow(/changed/);
  expect(mocks.request).toHaveBeenCalledTimes(1);
  await disconnectOwner();
  expect(mocks.disconnect).toHaveBeenCalledOnce();
});
it("rejects a restored session for the wrong network", async () => {
  mocks.session = session("stellar:wrong");
  const { connectOwner } = await import("@/integrations/stellar/appkit");
  await expect(connectOwner(() => true)).rejects.toThrow(/Select Stellar/);
  expect(mocks.disconnect).toHaveBeenCalledOnce();
  expect(mocks.request).not.toHaveBeenCalled();
});
it("cleans up a cancelled modal and supports retry", async () => {
  mocks.connect.mockImplementationOnce(() => {
    const change = mocks.subscribeState.mock.calls[0]![0];
    change({ open: true });
    change({ open: false });
    return new Promise(() => {});
  });
  const { connectOwner } = await import("@/integrations/stellar/appkit");
  await expect(connectOwner(() => true)).rejects.toThrow(/cancelled/);
  expect(mocks.resetWalletConnectUri).toHaveBeenCalledOnce();
  expect((await connectOwner(() => true)).address).toBe("GOWNER");
});
