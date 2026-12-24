import { createContext, useContext, useState, type ReactNode } from "react";
import { useIsMutating, useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { NGN, decimal, formatAsset, parseUnits, type Asset } from "../../../mobile/lib/assets";
import { assetCatalog, assetReply } from "@/lib/api-schemas/assets";
import { request as api } from "./client";

const Context = createContext<{
  setupOwner?: string | undefined;
  asset: Asset;
  selector: ReactNode;
  quickSelector: ReactNode;
  previewXlm: boolean;
  hidden: boolean;
  toggleBalance: () => void;
  setLocked: (locked: boolean) => void;
}>({
  asset: NGN,
  selector: null,
  quickSelector: null,
  previewXlm: false,
  hidden: false,
  toggleBalance: () => {},
  setLocked: () => {},
});

export function AssetProvider({
  owner,
  children,
  allowPreview = false,
}: {
  owner: string;
  children: ReactNode;
  allowPreview?: boolean;
}) {
  const [setupOwner] = useState(() => {
    try {
      return allowPreview && sessionStorage.getItem("callit.varial.pending") === owner
        ? owner
        : undefined;
    } catch {
      return undefined;
    }
  });
  const navigate = useNavigate();
  const previewKey = "callit.stellarWallet." + owner;
  const [preview, setPreview] = useState(() => {
    if (!allowPreview) return false;
    if (setupOwner) return true;
    try {
      return sessionStorage.getItem(previewKey) === "true";
    } catch {
      return false;
    }
  });
  const key = "callit.asset." + owner;
  const visibilityKey = "callit.hideBalance." + owner;
  const [hidden, setHidden] = useState(() => {
    try {
      return sessionStorage.getItem(visibilityKey) === "true";
    } catch {
      return false;
    }
  });
  function toggleBalance() {
    setHidden(!hidden);
    try {
      sessionStorage.setItem(visibilityKey, String(!hidden));
    } catch {
      // Keep the current page usable when browser storage is disabled.
    }
  }
  const [selected, setSelected] = useState(() => {
    try {
      return sessionStorage.getItem(key) || NGN.id;
    } catch {
      return NGN.id;
    }
  });
  const pending = useIsMutating();
  const [locked, setLocked] = useState(false);
  const catalog = useQuery({
    queryKey: ["player", "assets", owner],
    queryFn: async () => assetCatalog.parse(await api("assets")).assets,
    retry: false,
  });
  function switchTo(id: string) {
    if (id === "preview/xlm") {
      try {
        sessionStorage.setItem(previewKey, "true");
      } catch {
        // The wallet page also offers a local XLM switch.
      }
      if (allowPreview) setPreview(true);
      else void navigate({ to: "/wallet" });
      return;
    }
    setPreview(false);
    setSelected(id);
    try {
      sessionStorage.removeItem(previewKey);
      sessionStorage.setItem(key, id);
    } catch {
      /* Storage can be disabled in private browsing. */
    }
  }
  const asset = selected === NGN.id ? NGN : catalog.data?.find((a) => a.id === selected);
  if (!asset)
    return (
      <article>
        <p>{catalog.isPending ? "Checking wallets…" : "The selected wallet is unavailable."}</p>
        <button onClick={() => switchTo(NGN.id)}>Use NGN wallet</button>
      </article>
    );
  const offerXlm = preview || !catalog.data?.some((a) => a.symbol === "XLM");
  const previewXlm = allowPreview && preview;
  const current = previewXlm ? "preview/xlm" : selected;
  const currencies = [
    NGN,
    ...(catalog.data ?? []),
    ...(offerXlm ? [{ id: "preview/xlm", symbol: "XLM" }] : []),
  ];
  const selector = (
    <label>
      <span className="asset-label">Wallet asset</span>
      <select
        value={current}
        disabled={pending > 0 || locked}
        onChange={(e) => switchTo(e.target.value)}
      >
        <option value="NGN">NGN</option>
        {offerXlm && <option value="preview/xlm">XLM</option>}
        {catalog.data?.map((a) => (
          <option value={a.id} key={a.id}>
            {a.symbol} · {a.id}
          </option>
        ))}
      </select>
      {catalog.error && !allowPreview && (
        <button className="secondary" onClick={() => void catalog.refetch()}>
          Retry other wallets
        </button>
      )}
    </label>
  );
  const quickSelector = (
    <div className="chips" role="group" aria-label="Quick currency selector">
      {currencies.map((currency) => (
        <button
          key={currency.id}
          type="button"
          aria-pressed={currency.id === current}
          disabled={pending > 0 || locked}
          onClick={() => switchTo(currency.id)}
        >
          {currency.symbol}
          {currencies.some(
            (other) => other.id !== currency.id && other.symbol === currency.symbol,
          ) && " · " + currency.id}
        </button>
      ))}
    </div>
  );
  return (
    <Context.Provider
      key={current}
      value={{
        setupOwner,
        asset,
        selector,
        quickSelector,
        previewXlm,
        setLocked,
        hidden,
        toggleBalance,
      }}
    >
      {children}
    </Context.Provider>
  );
}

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
  const {
    setupOwner,
    asset,
    selector,
    quickSelector,
    previewXlm,
    setLocked,
    hidden,
    toggleBalance,
  } = useContext(Context);
  const client = walletClient(asset);
  const balance = (value: string | number) => (hidden ? "••••••" : client.money(value));
  return {
    ...client,
    setupOwner,
    selector,
    quickSelector,
    previewXlm,
    setLocked,
    balance,
    hidden,
    toggleBalance,
  };
}

export function StakeInput() {
  const { asset, money } = useWallet();
  const min = decimal(asset.minStake, asset.decimals);
  return (
    <label>
      Stake ({money(asset.minStake)} – {money(asset.maxStake)})
      <input
        name="amount"
        required
        type={asset.id === "NGN" ? "number" : "text"}
        inputMode="decimal"
        min={min}
        max={decimal(asset.maxStake, asset.decimals)}
        step={decimal("1", asset.decimals)}
        key={asset.id}
        defaultValue={min}
        placeholder={min}
        onChange={(e) => {
          const input = e.currentTarget;
          input.setCustomValidity("");
          if (!input.value) return;
          try {
            const n = BigInt(parseUnits(input.value, asset));
            if (n < BigInt(asset.minStake) || n > BigInt(asset.maxStake))
              input.setCustomValidity("Stake outside the allowed range.");
          } catch {
            input.setCustomValidity(
              "Enter a positive amount with up to " + asset.decimals + " decimal places.",
            );
          }
        }}
      />
    </label>
  );
}
