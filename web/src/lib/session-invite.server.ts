import type { ApiContext } from "@/lib/api-route";
import { gameError } from "@/lib/game.server";
import { z } from "zod/v4";
import { inviteLink } from "./invite-link";
import { sendEmail } from "./mailer.server";

const lobby = z.object({
  code: z.string().regex(/^[A-Z0-9]{6}$/),
  isCreator: z.literal(true),
  status: z.literal("lobby"),
  invites: z.array(z.string()),
});

export async function invitePlayer({
  input,
  supabase,
}: ApiContext<{ id: string; email: string }, string>) {
  const email = input.email.trim().toLowerCase();
  const params = { p_session: input.id };
  const { error } = await supabase.rpc("add_session_invite", { ...params, p_email: email });
  // The RPC checks capacity before it deduplicates existing invitations.
  if (error && !error.message.includes("SESSION_FULL")) gameError(error);
  const state = await supabase.rpc("get_session_state", params);
  const session = lobby.safeParse(state.data);
  if (state.error || !session.success || !session.data.invites.includes(email)) {
    if (error) gameError(error);
    return { invited: true, emailSent: false };
  }
  try {
    const url = new URL("/sign-in", process.env["VITE_APP_URL"]);
    if (url.protocol !== "https:" || url.username || url.password) throw Error("Invalid app URL");
    const code = session.data.code;
    const link = inviteLink(url.href, code);
    await sendEmail({
      to: email,
      subject: "Your Callit multiplayer invite • " + code,
      text: `You’re invited to a Callit multiplayer quiz. Sign in or create an account with this email to preview the session before joining.\n\n${link}\n\nOr enter code ${code} in Multiplayer while the lobby is open. Joining may require a stake. For adults 18+ only.`,
    });
    return { invited: true, emailSent: true };
  } catch (cause) {
    console.warn(
      "Invite email unavailable",
      (cause as { code?: string })?.code ?? "Check SMTP and app URL settings",
    );
    return { invited: true, emailSent: false };
  }
}
