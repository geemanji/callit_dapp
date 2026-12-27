export function withdrawalAmount(value: string) {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(value.trim());
  if (!match)
    throw Error("Enter a naira amount with up to two decimal places.");
  const amount =
    Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  if (!Number.isSafeInteger(amount) || amount <= 0)
    throw Error("Enter a positive withdrawal amount.");
  return amount;
}

export const naira = (kobo: number) => "₦" + (kobo / 100).toFixed(2);

export function transferNotice(status: string, amount: number) {
  if (status === "success") return naira(amount) + " transferred successfully.";
  if (status === "failed" || status === "reversed")
    return (
      "Transfer " + status + ". " + naira(amount) + " returned to your wallet."
    );
  return (
    naira(amount) +
    " pending. Funds are reserved. Check status before trying again."
  );
}
