import { useWithdrawal } from "@/hooks/useWithdrawal";

import { Status } from "@/player/ui";
import { naira, transferNotice } from "@/utils/withdrawal";

export function BankWithdrawal({ balanceCents }: { balanceCents: number }) {
  const available = (balanceCents / 100).toFixed(2);
  const { action, options, latest, disabled, review, setReview, refresh, submit } = useWithdrawal();
  return (
    <div className="stack">
      <Status state={options} />
      {options.data && (
        <>
          <strong>
            Paystack{" "}
            {options.data.domain === "test"
              ? "test transfer · No real bank payout"
              : "bank transfer"}
          </strong>
          {latest && (
            <div role="status" style={{ overflowWrap: "anywhere" }}>
              <p>{transferNotice(latest.status, latest.amountCents)}</p>
              <small>{latest.reference}</small>
            </div>
          )}
          <button type="button" className="secondary" disabled={disabled} onClick={refresh}>
            Refresh withdrawal status
          </button>
          {latest?.status !== "pending" &&
            (options.data.banks.length === 0 ? (
              <p>Bank list unavailable. Try refreshing.</p>
            ) : (
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  if (disabled) return;
                  submit(event.currentTarget);
                }}
              >
                <label>
                  Bank
                  <input
                    name="bank"
                    required
                    list="withdrawal-banks"
                    autoComplete="off"
                    placeholder="Search by bank name"
                    disabled={disabled || !!review}
                  />
                </label>
                <datalist id="withdrawal-banks">
                  {options.data.banks.map((b) => (
                    <option key={b.code} value={b.name}>
                      {b.code}
                    </option>
                  ))}
                </datalist>
                <label>
                  Account number
                  <input
                    name="account"
                    required
                    inputMode="numeric"
                    pattern="[0-9]{10}"
                    maxLength={10}
                    autoComplete="off"
                    disabled={disabled || !!review}
                  />
                </label>
                <label>
                  Amount in naira
                  <input
                    name="amount"
                    type="number"
                    required
                    min="0.01"
                    max={available}
                    step="0.01"
                    disabled={disabled || !!review}
                  />
                </label>
                {!review && (
                  <button
                    type="button"
                    className="secondary"
                    disabled={disabled || balanceCents <= 0}
                    onClick={(event) => {
                      const field = event.currentTarget.form?.elements.namedItem("amount");
                      if (field instanceof HTMLInputElement) field.value = available;
                    }}
                  >
                    Withdraw all
                  </button>
                )}
                {review && (
                  <>
                    <p>
                      Send {naira(review.amountCents)} to <strong>{review.name}</strong>?
                    </p>
                    <button
                      type="button"
                      className="secondary"
                      disabled={disabled}
                      onClick={() => {
                        setReview(undefined);
                        action.reset();
                      }}
                    >
                      Edit details
                    </button>
                  </>
                )}
                <button disabled={disabled}>
                  {action.isPending
                    ? "Processing…"
                    : review
                      ? "Confirm withdrawal"
                      : "Review withdrawal"}
                </button>
              </form>
            ))}
        </>
      )}
      <Status state={action} />
    </div>
  );
}
