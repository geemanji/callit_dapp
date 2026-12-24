import { z } from "zod/v4";
import { apiError, type ApiContext } from "@/lib/api-route";
import { gameError } from "@/lib/game.server";

const lobby = z.object({
  code: z.string().regex(/^[A-Z0-9]{6}$/),
  status: z.string(),
  isCreator: z.boolean(),
  invites: z.array(z.string()),
});

async function sendInvite(id: string, email: string, code: string) {
  const key = process.env["RESEND_API_KEY"]?.trim();
  const from = process.env["RESEND_FROM_EMAIL"]?.trim();
  const base = process.env["VITE_APP_URL"]?.trim();
  if (!key || !from || !base) {
    console.warn("Multiplayer email requires RESEND_API_KEY, RESEND_FROM_EMAIL and VITE_APP_URL.");
    return false;
  }
  try {
    const url = new URL(base);
    if (!["https:", "http:"].includes(url.protocol) || url.username || url.password) return false;
    url.search = "";
    url.hash = "";
    url.pathname = url.pathname.replace(/\/+$/, "") + "/multiplayer";
    const text = [
      "You're invited to a Callit multiplayer session.",
      "Invite code: " + code,
      "Open " + url.href + " and enter the code to preview the session.",
      "Review the stake and who pays before joining. You can ignore this invitation.",
    ].join("\n\n");
    const result = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + key,
        "Content-Type": "application/json",
        "Idempotency-Key": "invite/" + id + "/" + email,
      },
      body: JSON.stringify({ from, to: [email], subject: "Callit multiplayer invitation", text }),
      signal: AbortSignal.timeout(10000),
    });
    if (result.ok && z.object({ id: z.string().min(1) }).safeParse(await result.json()).success)
      return true;
    console.warn("Multiplayer email was not accepted", result.status);
  } catch {
    console.warn("Could not confirm multiplayer email submission.");
  }
  return false;
}

export async function invitePlayer({
  input,
  supabase,
}: ApiContext<{ id: string; email: string }, string>) {
  const email = input.email.trim().toLowerCase();
  const params = { p_session: input.id };
  const { error } = await supabase.rpc("add_session_invite", { ...params, p_email: email });
  // The RPC checks the limit before deduplicating. Allow a retry of an existing invite at capacity.
  if (error && !error.message.includes("SESSION_FULL")) gameError(error);
  const state = await supabase.rpc("get_session_state", params);
  if (state.error) gameError(state.error);
  const session = lobby.parse(state.data);
  if (!session.isCreator) throw apiError(403, "Only the host can invite players.");
  if (session.status !== "lobby") throw apiError(409, "This session has already started.");
  if (!session.invites.includes(email)) {
    if (error) gameError(error);
    throw apiError(409, "Invite not saved. Refresh and try again.");
  }
  if (!(await sendInvite(input.id, email, session.code))) {
    throw apiError(
      424,
      "Invite saved in Callit. Email sending was not confirmed. Share the code or retry.",
    );
  }
  return { invited: true };
}
