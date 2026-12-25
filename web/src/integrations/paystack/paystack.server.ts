import { supabaseAdmin as db } from "@/integrations/supabase/client.server";
import { apiError } from "@/lib/api-route";

export function config() {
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
    .is("failed_at", null)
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

async function signed(request: Request, raw: ArrayBuffer) {
  const header = request.headers.get("paystack-signature");
  const secret = process.env["PAYSTACK_WEBHOOK_SECRET"]?.trim();
  // Once a signing secret is configured, never downgrade to the API key.
  if (secret && !secret.startsWith("whsec_")) return false;
  let signatures = [request.headers.get("x-paystack-signature") ?? ""];
  let payload = raw;
  if (header !== null) {
    if (!secret) return false;
    const fields = header.split(",").map((part) => part.trim());
    const timestamp = fields.find((v) => v.startsWith("t="))?.slice(2);
    if (
      !timestamp ||
      !/^\d+$/.test(timestamp) ||
      Math.abs(Date.now() / 1000 - Number(timestamp)) > 300
    )
      return false;
    signatures = fields
      .filter((v) => /^v1=whk_[^:]+:/.test(v))
      .map((v) => v.slice(v.indexOf(":") + 1));
    const prefix = new TextEncoder().encode(timestamp + ".");
    const bytes = new Uint8Array(prefix.length + raw.byteLength);
    bytes.set(prefix);
    bytes.set(new Uint8Array(raw), prefix.length);
    payload = bytes.buffer;
  } else if (secret) return false;
  const valid = signatures.filter((s) => /^[a-f0-9]{128}$/i.test(s));
  if (!valid.length) return false;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret || config().key),
    { name: "HMAC", hash: "SHA-512" },
    false,
    ["verify"],
  );
  for (const signature of valid) {
    const bytes = Uint8Array.from(signature.match(/../g)!, (pair) => parseInt(pair, 16));
    if (await crypto.subtle.verify("HMAC", key, bytes, payload)) return true;
  }
  return false;
}

export async function webhook(request: Request) {
  const respond = (status: number) => new Response(null, { status });
  const raw = await request.arrayBuffer();
  if (!(await signed(request, raw))) return respond(401);
  let body;
  try {
    body = JSON.parse(new TextDecoder().decode(raw));
  } catch {
    return respond(400);
  }
  if (typeof body?.event !== "string") return respond(400);
  const { event, data } = body;
  const { domain } = config();
  if (data?.domain && data.domain !== domain) return respond(200);
  if (event === "charge.success" || event === "charge.failed") {
    const reference = data?.reference;
    if (typeof reference !== "string" || !/^callit-[a-f0-9-]{36}$/.test(reference))
      return respond(200);
    if (event === "charge.success") {
      const result = await confirmPayment(reference);
      return respond(result.credited ? 200 : 503);
    }
    const { error } = await db
      .from("paystack_deposits")
      .update({ failed_at: new Date().toISOString() })
      .eq("domain", domain)
      .eq("reference", reference)
      .is("credited_at", null)
      .is("failed_at", null);
    if (error) return respond(503);
  } else if (["transfer.success", "transfer.failed", "transfer.reversed"].includes(event)) {
    if (
      typeof data?.transfer_code !== "string" ||
      !data.transfer_code ||
      !Number.isSafeInteger(data.amount) ||
      data.amount <= 0 ||
      typeof data.currency !== "string"
    )
      return respond(400);
    const { error } = await db.from("paystack_transfer_events").upsert(
      {
        domain,
        event,
        transfer_code: data.transfer_code,
        reference: typeof data.reference === "string" ? data.reference : null,
        amount: data.amount,
        currency: data.currency,
      },
      { onConflict: "domain,transfer_code,event", ignoreDuplicates: true },
    );
    if (error) return respond(503);
    if (typeof data.reference === "string" && /^wd-[a-f0-9-]{36}$/.test(data.reference)) {
      const { reconcileTransfer } = await import("./withdrawal.server");
      const status = await reconcileTransfer(data.reference, domain);
      if (
        !status ||
        status === "pending" ||
        (event === "transfer.reversed" && status === "success")
      )
        return respond(503);
    }
  }
  return respond(200);
}
