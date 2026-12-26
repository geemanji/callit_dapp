import { useDeposit } from "@/hooks/usePayments";
import { useMe } from "@/hooks/usePlayer";
import { useState, type ReactNode } from "react";
import { useAssetCatalog } from "@/hooks/useAssetCatalog";
import { useWallet, WalletContext } from "@/hooks/useWallet";
import { useNavigate } from "@tanstack/react-router";
import { NGN, XLM, decimal, parseUnits, formatAsset } from "../../../mobile/lib/assets";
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

  const [locked, setLocked] = useState(false);
  const { pending, catalog } = useAssetCatalog(owner);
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
  // Stellar markets use the common market list, never another token's market IDs.
  const asset = preview || selected === NGN.id ? NGN : catalog.data?.find((a) => a.id === selected);
  if (!asset)
    return (
      <article>
        <p>{catalog.isPending ? "Checking wallets…" : "The selected wallet is unavailable."}</p>
        <button onClick={() => switchTo(NGN.id)}>Use NGN wallet</button>
      </article>
    );
  const offerXlm = preview || allowPreview || !catalog.data?.some((a) => a.symbol === "XLM");
  const previewXlm = allowPreview && preview;
  const current = preview ? "preview/xlm" : selected;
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
  return (
    <WalletContext.Provider
      key={current}
      value={{
        showXlm: preview,
        setupOwner,
        asset,
        selector,
        previewXlm,
        setLocked,
        hidden,
        toggleBalance,
      }}
    >
      {children}
    </WalletContext.Provider>
  );
}

export function StakeInput() {
  const { asset: selected, previewXlm } = useWallet();
  const asset = previewXlm ? XLM : selected;
  const me = useMe();
  const min = decimal(asset.minStake, asset.decimals);
  return (
    <>
      {" "}
      <label>
        {previewXlm
          ? "Stake (XLM)"
          : `Stake (${formatAsset(asset.minStake, asset)} – ${formatAsset(asset.maxStake, asset)})`}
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
      {asset.id === NGN.id && me.data && BigInt(me.data.balanceCents) < BigInt(NGN.minStake) && (
        <FundStake />
      )}
    </>
  );
}

function FundStake() {
  const { action, deposit } = useDeposit();
  return (
    <div>
      <button
        type="button"
        className="secondary"
        disabled={action.isPending}
        onClick={() => deposit(Number(NGN.minStake))}
      >
        Add {formatAsset(NGN.minStake, NGN)} with Paystack
      </button>
      {action.error && <p role="alert">{action.error.message}</p>}
    </div>
  );
}
