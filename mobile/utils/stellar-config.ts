type Settings = {
  network?: string | undefined;
  contractId?: string | undefined;
  rpcUrl?: string | undefined;
  verifier?: string | undefined;
  accountHash?: string | undefined;
};

export function stellarConfig(settings: Settings) {
  const name = settings.network?.trim().toLowerCase() || "testnet";
  if (name !== "testnet" && name !== "mainnet")
    throw Error("STELLAR_NETWORK must be testnet or mainnet.");
  const testnet = name === "testnet";
  function setting(value: string | undefined, fallback: string, label: string) {
    const result = value?.trim() || (testnet ? fallback : "");
    if (!result || (!testnet && result === fallback))
      throw Error("Set a mainnet STELLAR_" + label + ".");
    return result;
  }
  const contractId = setting(
    settings.contractId,
    "CALHSMWRM7GTUWXHXY4TYTVY23O3FWBJKHAOQ4ZOW6SHAVIXWOY62RUQ",
    "CONTRACT_ID",
  );
  const rpcUrl = setting(
    settings.rpcUrl,
    "https://soroban-testnet.stellar.org",
    "RPC_URL",
  );
  const verifier = setting(
    settings.verifier,
    "CDLYSMCHFWTHHVKQZH6XIOGL3GSUBD2DUKWLH3PD2ANSYYC5CPU6TZGF",
    "VERIFIER_ID",
  );
  const accountHash =
    settings.accountHash?.trim() ||
    (testnet
      ? "a1c77d78100f2bc7d0c2cdc6595bda11a84d75edf4124cfb8c04246e245a38dd"
      : "");
  if (
    !/^https:\/\//i.test(rpcUrl) ||
    !/^[a-f0-9]{64}$/i.test(accountHash) ||
    ![contractId, verifier].every((id) => /^C[A-Z2-7]{55}$/.test(id))
  )
    throw Error(
      "Check Stellar contract IDs, HTTPS RPC URL and account WASM hash.",
    );
  return {
    name,
    testnet,
    contractId,
    rpcUrl,
    verifier,
    accountHash,
    explorer:
      "https://stellar.expert/explorer/" +
      (testnet ? "testnet" : "public") +
      "/tx/",
  };
}

export const stellar = stellarConfig({
  network: process.env.EXPO_PUBLIC_STELLAR_NETWORK,
  contractId: process.env.EXPO_PUBLIC_STELLAR_CONTRACT_ID,
  rpcUrl: process.env.EXPO_PUBLIC_STELLAR_RPC_URL,
  verifier: process.env.EXPO_PUBLIC_STELLAR_VERIFIER_ID,
  accountHash: process.env.EXPO_PUBLIC_STELLAR_ACCOUNT_WASM_HASH,
});
