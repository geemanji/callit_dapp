import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { transactionFilter } from "./api-schemas/staff-transactions";
import { apiError } from "./api-route";
import { confirmPayment, paymentDomain } from "@/integrations/paystack/paystack.server";

type Session = { supabase: SupabaseClient<Database>; userId: string };

async function requireStaff({ supabase, userId }: Session) {
  const { data, error } = await supabase.rpc("has_role", { _user_id: userId, _role: "staff" });
  if (error || data !== true) throw apiError(403, "Staff access required.");
}

export async function verifyStaffDeposit(session: Session, reference: string) {
  await requireStaff(session);
  // The payment record determines the recipient and amount, never the staff caller.
  return confirmPayment(reference);
}

export async function listStaffTransactions(
  session: Session,
  filter: typeof transactionFilter._output,
  page: number,
) {
  await requireStaff(session);
  const size = 20;
  const start = page * size;
  const domain = filter === "pending" ? paymentDomain() : null;
  const ledger = supabaseAdmin
    .from("wallet_transactions")
    .select("id,user_id,kind,amount_cents,created_at,note");
  if (filter === "deposit" || filter === "withdrawal") ledger.eq("kind", filter);
  const { data, error } = domain
    ? await supabaseAdmin
        .from("paystack_deposits")
        .select("reference,user_id,amount_kobo,created_at")
        .eq("domain", domain)
        .is("credited_at", null)
        .is("failed_at", null)
        .order("created_at", { ascending: false })
        .order("reference")
        .range(start, start + size)
    : await ledger
        .order("created_at", { ascending: false })
        .order("id")
        .range(start, start + size);
  if (error) throw apiError(503, "Could not load transactions.");
  const records = data.slice(0, size);
  const names = new Map<string, string>();
  if (records.length) {
    const profiles = await supabaseAdmin
      .from("profiles")
      .select("id,display_name")
      .in("id", [...new Set(records.map((row) => row.user_id))]);
    if (profiles.error) throw apiError(503, "Could not load player names.");
    for (const profile of profiles.data) names.set(profile.id, profile.display_name);
  }
  return {
    domain,
    hasMore: data.length > size,
    rows: records.map((row) => ({
      id: "reference" in row ? row.reference : row.id,
      player: names.get(row.user_id) || "Unknown player",
      playerId: row.user_id,
      note: "note" in row ? row.note : null,
      createdAt: row.created_at,
      kind: "kind" in row ? row.kind : "deposit",
      amountKobo: "amount_kobo" in row ? row.amount_kobo : row.amount_cents,
      reference: "reference" in row ? row.reference : null,
    })),
  };
}
