import { supabaseAdmin as db } from "@/integrations/supabase/client.server";
import { apiError } from "./api-route";

function config() {
  const key = process.env["PAYSTACK_SECRET_KEY"];
  const domain = key?.startsWith("sk_test_") ? "test" : "live";
  if (
    !key ||
    (domain === "live" &&
      (!key.startsWith("sk_live_") || process.env["PAYSTACK_LIVE_ENABLED"] !== "true"))
  )
    throw apiError(503, "Paystack checkout is unavailable.");
  return { key, domain } as const;
}

export function paymentDomain() {
  return config().domain;
}

async function paystack(path: string, body?: object) {
  const response = await fetch("https://api.paystack.co/transaction/" + path, {
    method: body ? "POST" : "GET",
    headers: { Authorization: "Bearer " + config().key, "Content-Type": "application/json" },
    ...(body ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(15000),
    redirect: "error",
  });
  const result = (await response.json()) as {
    status: boolean;
    data?: {
      status?: string;
      reference?: string;
      domain?: string;
      currency?: string;
      amount?: number;
      authorization_url?: string;
    };
  };
  if (!response.ok || result.status !== true || !result.data)
    throw apiError(502, "Paystack could not confirm this request. Try again.");
  return result.data;
}

export async function startPayment(userId: string, amount: number, request: Request) {
  const { domain } = config();
  let origin = process.env["VITE_APP_URL"];
  const app = new URL(request.url);
  const local = (host: string) => ["localhost", "127.0.0.1", "[::1]"].includes(host);
  // A local development URL may point to a different port than the running app.
  if (
    domain === "test" &&
    (!origin || local(new URL(origin).hostname)) &&
    request.headers.get("origin") === app.origin &&
    (local(app.hostname) || app.protocol === "https:")
  ) {
    origin = app.origin;
  }
  if (!origin || !process.env["SUPABASE_SERVICE_ROLE_KEY"])
    throw apiError(503, "Paystack checkout is not configured yet.");
  const callback = new URL("/wallet", origin);
  if (domain === "live" && (callback.protocol !== "https:" || local(callback.hostname)))
    throw apiError(503, "Configure a public HTTPS app URL for live payments.");
  const {
    data: { user },
    error,
  } = await db.auth.admin.getUserById(userId);
  if (error || !user?.email) throw apiError(400, "An account email is required.");
  const reference = "callit-" + crypto.randomUUID();
  const data = await paystack("initialize", {
    email: user.email,
    amount,
    currency: "NGN",
    reference,
    callback_url: callback.href,
  });
  if (
    data.reference !== reference ||
    typeof data.authorization_url !== "string" ||
    !data.authorization_url.startsWith("https://checkout.paystack.com/")
  )
    throw apiError(502, "Invalid checkout response.");
  const stored = await db
    .from("paystack_deposits")
    .insert({ reference, user_id: userId, amount_kobo: amount, domain });
  if (stored.error) throw apiError(503, "Could not prepare your deposit.");
  return { url: data.authorization_url };
}

export async function pendingPayments(userId: string) {
  const { domain } = config();
  if (!process.env["SUPABASE_SERVICE_ROLE_KEY"])
    throw apiError(503, "Payment history is not configured yet.");
  const { data, error } = await db
    .from("paystack_deposits")
    .select("reference,amount_kobo,created_at")
    .eq("user_id", userId)
    .eq("domain", domain)
    .is("credited_at", null)
    .order("created_at", { ascending: false });
  if (error) throw apiError(503, "Unable to load pending deposits.");
  return { deposits: data };
}

export async function confirmPayment(reference: string, owner?: string) {
  const { domain } = config();
  const { data: row, error } = await db
    .from("paystack_deposits")
    .select("user_id,amount_kobo,credited_at")
    .eq("reference", reference)
    .eq("domain", domain)
    .maybeSingle();
  if (error) throw apiError(503, "Unable to check this deposit.");
  if (!row || (owner !== undefined && owner !== row.user_id))
    throw apiError(404, "Deposit not found.");
  if (row.credited_at) return { credited: true };
  const data = await paystack("verify/" + encodeURIComponent(reference));
  if (data.status !== "success") return { credited: false };
  if (
    data.reference !== reference ||
    data.domain !== domain ||
    data.amount !== row.amount_kobo ||
    data.currency !== "NGN"
  )
    throw apiError(409, "Payment details do not match this deposit. Contact support.");
  const credit = await db.rpc("credit_paystack", {
    p_reference: reference,
    p_amount: row.amount_kobo,
    p_domain: domain,
  });
  if (credit.error) throw apiError(503, "Your payment is awaiting wallet confirmation.");
  return { credited: true };
}

export async function webhook(request: Request) {
  const signature = request.headers.get("x-paystack-signature") ?? "";
  if (!/^[a-f0-9]{128}$/i.test(signature)) return new Response(null, { status: 401 });
  const raw = await request.arrayBuffer();
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(config().key),
    { name: "HMAC", hash: "SHA-512" },
    false,
    ["verify"],
  );
  const bytes = Uint8Array.from(signature.match(/../g)!, (pair) => parseInt(pair, 16));
  if (!(await crypto.subtle.verify("HMAC", key, bytes, raw)))
    return new Response(null, { status: 401 });
  const event = JSON.parse(new TextDecoder().decode(raw));
  if (event.event === "charge.success" && /^callit-[a-f0-9-]{36}$/.test(event.data?.reference)) {
    const result = await confirmPayment(event.data.reference);
    if (!result.credited) return new Response(null, { status: 503 });
  }
  return new Response(null, { status: 200 });
}
