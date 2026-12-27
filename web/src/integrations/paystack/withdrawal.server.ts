import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod/v4";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { apiError } from "@/lib/api-route";
import { config } from "@/integrations/paystack/paystack.server";

const db: SupabaseClient = supabaseAdmin;
const table = "paystack_withdrawals";
const state = z.enum(["pending", "success", "failed", "reversed"]);
const bank = z.object({ name: z.string(), code: z.string() });
const transferBank = bank.extend({
  code: z.string().regex(/^\d{2,10}$/),
  active: z.boolean().nullish(),
  supports_transfer: z.boolean().nullish(),
});
const row = z.object({
  reference: z.string(),
  amount_kobo: z.number().int(),
  recipient_code: z.string(),
  status: state,
});
function withdrawalDomain() {
  const { domain } = config();
  if (domain === "live" && process.env["PAYSTACK_LIVE_WITHDRAWALS_ENABLED"] !== "true")
    throw apiError(403, "Live bank withdrawals are disabled.");
  return domain;
}

async function call(path: string, body?: object) {
  const response = await fetch("https://api.paystack.co/" + path, {
    method: body ? "POST" : "GET",
    headers: { Authorization: "Bearer " + config().key, "Content-Type": "application/json" },
    ...(body ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(15000),
    redirect: "error",
  }).catch(() => {
    // Never log the account resolution URL or the Paystack response body.
    throw apiError(408, "Paystack did not respond. Check your withdrawal status.");
  });
  const result = (await response.json()) as {
    status?: boolean;
    data?: unknown;
    code?: string;
    message?: string;
    meta?: { next?: string };
  };
  return {
    ok: response.ok && result.status === true,
    data: result.data,
    next: result.meta?.next,
    reason: [
      "insufficient_balance",
      "transfer_not_allowed",
      "invalid_recipient",
      "transfer_limit_exceeded",
    ].includes(result.code ?? "")
      ? result.code
      : response.status,
    rejected:
      result.status === false &&
      [400, 401, 403, 422].includes(response.status) &&
      !/duplicate|reference|already|timeout/i.test(
        String(result.code) + " " + String(result.message),
      ),
  };
}

async function settle(
  w: z.infer<typeof row>,
  domain: string,
  status: z.infer<typeof state>,
  code: string | null,
) {
  const { data, error } = await db.rpc("settle_paystack_withdrawal", {
    p_reference: w.reference,
    p_domain: domain,
    p_amount: w.amount_kobo,
    p_recipient: w.recipient_code,
    p_code: code,
    p_status: status,
  });
  if (error) throw Error("Withdrawal settlement unavailable.");
  return state.parse(data);
}

// A webhook is a notification. Only Paystack's matching verification can settle a transfer.
export async function reconcileTransfer(reference: string, domain: string) {
  const { data, error } = await db
    .from(table)
    .select("reference,amount_kobo,recipient_code,status")
    .eq("reference", reference)
    .eq("domain", domain)
    .maybeSingle();
  if (error || !data || data.status === "review") return null;
  const w = row.parse(data);
  if (w.status === "failed" || w.status === "reversed") return w.status;
  const response = await call("transfer/verify/" + encodeURIComponent(reference));
  const verified = z
    .object({
      reference: z.literal(reference),
      domain: z.literal(domain),
      currency: z.literal("NGN"),
      amount: z.literal(w.amount_kobo),
      transfer_code: z.string().min(1),
      recipient: z.object({ recipient_code: z.literal(w.recipient_code) }),
      status: z.string(),
    })
    .safeParse(response.data);
  if (!response.ok || !verified.success) return null;
  const { status, transfer_code } = verified.data;
  const next =
    status === "success" || status === "reversed"
      ? status
      : ["failed", "rejected", "abandoned", "blocked"].includes(status)
        ? "failed"
        : "pending";
  return settle(w, domain, next, transfer_code);
}

async function listBanks() {
  const banks = new Map<string, z.infer<typeof bank>>();
  const query = new URLSearchParams({
    country: "nigeria",
    currency: "NGN",
    type: "nuban",
    perPage: "100",
    use_cursor: "true",
  });
  const seen = new Set<string>();
  do {
    const page = await call("bank?" + query);
    if (!page.ok) break;
    if (!Array.isArray(page.data)) break;
    for (const entry of page.data) {
      const parsed = transferBank.safeParse(entry);
      if (!parsed.success) continue;
      const { active, supports_transfer, name, code } = parsed.data;
      if (active !== false && supports_transfer !== false) banks.set(code, { name, code });
    }
    if (!page.next || seen.has(page.next)) break;
    seen.add(page.next);
    query.set("next", page.next);
  } while (seen.size < 20);
  return [...banks.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export async function options(userId: string) {
  const domain = withdrawalDomain();
  const latest = await db
    .from(table)
    .select("reference,amount_kobo,recipient_code,status")
    .eq("user_id", userId)
    .eq("domain", domain)
    .not("submitted_at", "is", null)
    .order("submitted_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (latest.error)
    throw apiError(409, "Withdrawal history unavailable. Check the database setup.");
  const w = latest.data ? row.parse(latest.data) : null;
  if (w?.status === "pending") {
    w.status = (await reconcileTransfer(w.reference, domain).catch(() => null)) ?? "pending";
  }
  return {
    domain,
    banks: w?.status === "pending" ? [] : await listBanks().catch(() => []),
    latest: w ? { reference: w.reference, amountCents: w.amount_kobo, status: w.status } : null,
  };
}

type Input = {
  amountCents: number;
  bankCode?: string | undefined;
  accountNumber?: string | undefined;
  reference?: string | undefined;
};
async function balance(userId: string) {
  const result = await db.from("wallets").select("balance_cents").eq("user_id", userId).single();
  if (result.error || !result.data)
    throw apiError(409, "Check your wallet balance before continuing.");
  return Number(result.data.balance_cents);
}

export async function withdraw(userId: string, input: Input) {
  const domain = withdrawalDomain();
  const { amountCents, bankCode, accountNumber, reference } = input;
  // Paystack's NGN single-transfer range. Reject before reserving wallet funds.
  if (amountCents < 5000 || amountCents > 1_000_000_000)
    throw apiError(400, "Paystack accepts ₦50 to ₦10,000,000 per bank transfer.");
  if (!reference) {
    if (!bankCode || !accountNumber)
      throw apiError(400, "Select a bank and enter the account number.");
    const balanceCents = await balance(userId);
    if (balanceCents < amountCents) throw apiError(409, "Insufficient wallet balance.");
    const resolved = await call(
      "bank/resolve?" + new URLSearchParams({ bank_code: bankCode, account_number: accountNumber }),
    );
    const account = z
      .object({ account_number: z.literal(accountNumber), account_name: z.string().trim().min(1) })
      .safeParse(resolved.data);
    if (!resolved.ok || !account.success)
      throw apiError(422, "Check your bank and account number.");
    const accountName = account.data.account_name;
    const recipient = await call("transferrecipient", {
      type: "nuban",
      currency: "NGN",
      name: accountName,
      bank_code: bankCode,
      account_number: accountNumber,
    });

    const parsed = z
      .object({
        recipient_code: z.string().startsWith("RCP_"),
        domain: z.literal(domain),
        details: z.object({
          account_number: z.literal(accountNumber),
          bank_code: z.literal(bankCode),
        }),
      })
      .safeParse(recipient.data);
    if (!recipient.ok || !parsed.success) {
      console.log(recipient);
      throw apiError(422, "Paystack could not verify this recipient.");
    }
    const id = "wd-" + crypto.randomUUID();
    const { error } = await db.from(table).insert({
      reference: id,
      user_id: userId,
      amount_kobo: amountCents,
      domain,
      recipient_code: parsed.data.recipient_code,
    });
    if (error) {
      console.log(error);
      throw apiError(409, "Unable to save withdrawal review. No funds were deducted.");
    }
    return { balanceCents, reference: id, accountName, status: "review" as const };
  }
  if (bankCode || accountNumber) throw apiError(400, "Confirm only the reviewed withdrawal.");
  const reserved = await db.rpc("reserve_paystack_withdrawal", {
    p_reference: reference,
    p_user: userId,
    p_domain: domain,
    p_amount: amountCents,
  });
  if (reserved.error) {
    if (reserved.error.message.includes("REVIEW_EXPIRED"))
      throw apiError(409, "Review expired. Edit details and review again.");
    if (reserved.error.code === "23505")
      throw apiError(409, "Check your pending withdrawal first.");
    if (reserved.error.message.includes("INSUFFICIENT_FUNDS"))
      throw apiError(409, "Insufficient wallet balance.");
    throw apiError(409, "Check your withdrawal status or review the bank details again.");
  }
  const w = row.extend({ submit: z.boolean() }).parse(reserved.data);
  let status = w.status;
  if (w.submit && status === "pending") {
    try {
      const transfer = await call("transfer", {
        source: "balance",
        reference,
        amount: amountCents,
        currency: "NGN",
        recipient: w.recipient_code,
        reason: "Callit withdrawal",
      });
      if (transfer.rejected) {
        console.warn("Paystack rejected withdrawal", reference, transfer.reason);
        status = await settle(w, domain, "failed", null);
      } else if (
        transfer.ok &&
        z.object({ status: z.literal("otp") }).safeParse(transfer.data).success
      ) {
        console.warn("Withdrawal requires Paystack operator approval", reference);
      } else if (transfer.ok) status = (await reconcileTransfer(reference, domain)) ?? "pending";
    } catch {
      // A timeout may occur after Paystack accepted the transfer. Never send a second payout.
      console.warn("Paystack withdrawal needs reconciliation", reference);
    }
  }
  return { reference, status, balanceCents: await balance(userId) };
}
