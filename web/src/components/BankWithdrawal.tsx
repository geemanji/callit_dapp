import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { request } from "@/player/client";
import { Status, useAction } from "@/player/ui";
import { naira, transferNotice, withdrawalAmount } from "../../../mobile/lib/withdrawal";

type Transfer = { reference: string; amountCents: number; status: string };
type Options = { banks: { name: string; code: string }[]; domain: string; latest: Transfer | null };
const path = "wallet/withdraw";

export function BankWithdrawal() {
  const client = useQueryClient();
  const action = useAction();
  const [review, setReview] = useState<{ name: string; reference: string; amountCents: number }>();
  const options = useQuery({
    queryKey: ["player", "withdrawal-options"],
    queryFn: () => request<Options>(path),
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });
  const latest = options.data?.latest;
  const disabled = action.isPending || options.isFetching;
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
          <button
            type="button"
            className="secondary"
            disabled={disabled}
            onClick={async () => {
              await options.refetch();
              await client.invalidateQueries({ queryKey: ["player", "NGN"] });
            }}
          >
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
                  const form = new FormData(event.currentTarget);
                  const element = event.currentTarget;
                  action.mutate(async () => {
                    if (review) {
                      try {
                        await request(path, {
                          reference: review.reference,
                          amountCents: review.amountCents,
                        });
                        setReview(undefined);
                        element.reset();
                      } finally {
                        await options.refetch();
                      }
                      return;
                    }
                    const amountCents = withdrawalAmount(String(form.get("amount")));
                    const result = await request<{ accountName: string; reference: string }>(path, {
                      amountCents,
                      bankCode: form.get("bank"),
                      accountNumber: form.get("account"),
                    });
                    setReview({
                      name: result.accountName,
                      amountCents,
                      reference: result.reference,
                    });
                  });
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
