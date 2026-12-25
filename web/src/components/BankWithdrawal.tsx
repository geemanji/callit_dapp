import { useWithdrawal } from "@/hooks/useWithdrawal";

import { Status } from "@/player/ui";
import { naira, transferNotice } from "../../../mobile/lib/withdrawal";

export function BankWithdrawal() {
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
                  <select name="bank" required defaultValue="" disabled={disabled || !!review}>
                    <option value="" disabled>
                      Select a Nigerian bank
                    </option>
                    {options.data.banks.map((b) => (
                      <option value={b.code} key={b.code}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </label>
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
                  Amount in naira (₦500 – ₦1,000,000)
                  <input
                    name="amount"
                    type="number"
                    required
                    min="500"
                    max="1000000"
                    step="0.01"
                    disabled={disabled || !!review}
                  />
                </label>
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
