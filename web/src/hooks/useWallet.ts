import { createContext, useContext, useMemo, type ReactNode } from "react";
import { NGN, formatAsset, parseUnits, type Asset } from "../../../mobile/lib/assets";
import { assetReply } from "@/lib/api-schemas/assets";
import { request as api } from "@/player/client";

export const WalletContext = createContext<{
  setupOwner?: string | undefined;
  asset: Asset;
  selector: ReactNode;
  showXlm: boolean;
  previewXlm: boolean;
  hidden: boolean;
  toggleBalance: () => void;
  setLocked: (locked: boolean) => void;
}>({
  asset: NGN,
  selector: null,
  showXlm: false,
  previewXlm: false,
  hidden: false,
  toggleBalance: () => {},
  setLocked: () => {},
});

// The v1 view models use *Cents fields. Translate v2 atomic-unit strings at the
// boundary without ever converting them to a floating-point number.
function toView(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(toView);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => {
        if (k.endsWith("Cents")) throw Error("Legacy amount in asset response");
        if (!k.endsWith("Units")) return [k, toView(v)];
        if (typeof v !== "string" || !/^-?(0|[1-9]\d{0,77})$/.test(v))
          throw Error("Invalid asset amount");
        return [k.slice(0, -5) + "Cents", v];
      }),
    );
  }
  return value;
}
export function walletClient(asset: Asset) {
  const money = (value: string | number) => formatAsset(value, asset);
  function cents(form: FormData) {
    const units = parseUnits(String(form.get("amount")), asset);
    if (asset.id !== NGN.id) return units;
    const value = Number(units);
    if (!Number.isSafeInteger(value)) throw Error("Amount outside supported range");
    return value;
  }
  async function request<T>(
    route: string,
    body?: object,
    method = body ? "POST" : "GET",
  ): Promise<T> {
    if (asset.id === NGN.id || route === "features" || (route === "me" && method === "PATCH"))
      return api<T>(route, body, method);
    const [path, query] = route.split("?");
    const params = body ? { ...body } : JSON.parse(new URLSearchParams(query).get("input") || "{}");
    if ("stakeCents" in params) {
      params.stakeUnits = params.stakeCents;
      delete params.stakeCents;
      if (
        typeof params.stakeUnits !== "string" ||
        !/^[1-9]\d{0,77}$/.test(params.stakeUnits) ||
        BigInt(params.stakeUnits) < BigInt(asset.minStake) ||
        BigInt(params.stakeUnits) > BigInt(asset.maxStake)
      )
        throw Error("Stake outside the allowed range.");
    }
    if (path?.startsWith("wallet/")) throw Error("Crypto transfers are not enabled.");
    const reply = assetReply.parse(
      await api("assets", { assetId: asset.id, method, path, params }),
    );
    if (reply.assetId !== asset.id) throw Error("Wallet mismatch");
    return toView(reply.data) as T;
  }
  return { asset, money, cents, request };
}
export function useWallet() {
  const { showXlm, setupOwner, asset, selector, previewXlm, setLocked, hidden, toggleBalance } =
    useContext(WalletContext);
  const client = useMemo(() => walletClient(asset), [asset]);
  const balance = (value: string | number) => (hidden ? "••••••" : client.money(value));
  return {
    ...client,
    showXlm,
    setupOwner,
    selector,
    previewXlm,
    setLocked,
    balance,
    hidden,
    toggleBalance,
  };
}
