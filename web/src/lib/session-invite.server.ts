import { z } from "zod/v4";
import { createHash } from "node:crypto";
import { inviteLink } from "./invite-link";
import { apiError, type ApiContext } from "@/lib/api-route";
import { gameError } from "@/lib/game.server";

const lobby = z.object({
  code: z.string().regex(/^[A-Z0-9]{6}$/),
  status: z.string(),
  isCreator: z.boolean(),
  invites: z.array(z.string()),
});

export async function invitePlayer({
  input,
  supabase,
}: ApiContext<{ id: string; email: string }, string>) {
  const email = input.email.trim().toLowerCase();
  const params = { p_session: input.id };
  const { error } = await supabase.rpc("add_session_invite", { ...params, p_email: email });
  const { RESEND_API_KEY, INVITE_FROM_EMAIL, VITE_APP_URL } = process.env;
  const configured = RESEND_API_KEY && INVITE_FROM_EMAIL && VITE_APP_URL;
  if (!error && !configured) return { invited: true };
  // The RPC checks the limit before deduplicating. Allow a retry of an existing invite at capacity.
  if (error && !error.message.includes("SESSION_FULL")) gameError(error);
  const state = await supabase.rpc("get_session_state", params);
  if (state.error) gameError(state.error);
  const session = lobby.parse(state.data);
  if (!session.isCreator) throw apiError(403, "Only the host can invite players.");
  if (session.status !== "lobby") throw apiError(409, "This session has already started.");
  if (!session.invites.includes(email)) {
    if (error) gameError(error);
    throw apiError(409, "Invitation was not saved.");
  }
  if (!configured) return { invited: true };
  try {
    const url = new URL("/sign-in", VITE_APP_URL);
    if (url.protocol !== "https:" || url.username || url.password) throw Error("Invalid app URL");
    const link = inviteLink(url.href, session.code);
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      signal: AbortSignal.timeout(8000),
      headers: {
        Authorization: "Bearer " + RESEND_API_KEY,
        "Content-Type": "application/json",
        "Idempotency-Key": createHash("sha256")
          .update(input.id + ":" + email)
          .digest("hex"),
      },
      body: JSON.stringify({
        from: INVITE_FROM_EMAIL,
        to: [email],
        subject: "Your Callit multiplayer invite • " + session.code,
        text: `You’re invited to a Callit multiplayer quiz. Sign in or create an account with this email to preview the session before joining.\n\n${link}\n\nOr enter code ${session.code} in Multiplayer while the lobby is open. Joining may require a stake. For adults 18+ only.`,
      }),
    });
    if (response.ok) return { invited: true, emailSent: true };
    console.warn("Invite email rejected", response.status);
  } catch {
    console.warn("Invite email unavailable");
  }
  return { invited: true, emailSent: false };
}
