import { useXlmClaim } from "@/hooks/useXlmMarket";

export function XlmClaim() {
  const claim = useXlmClaim();
  return (
    <details>
      <summary>Claim an XLM payout or refund</summary>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!claim.isPending) claim.submit(new FormData(e.currentTarget));
        }}
      >
        <label>
          Market ID
          <input name="market" required disabled={claim.isPending} />
        </label>
        <button disabled={claim.isPending}>{claim.isPending ? "Checking…" : "Claim XLM"}</button>
        {claim.error && <p role="alert">{claim.error.message}</p>}
        {claim.isSuccess && <p role="status">Claim confirmed. Check your Callit balance.</p>}
      </form>
    </details>
  );
}
