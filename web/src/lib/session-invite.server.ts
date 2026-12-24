import { z } from "zod/v4";
import { apiError, type ApiContext } from "@/lib/api-route";
import { gameError } from "@/lib/game.server";

const lobby = z.object({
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
  if (!error) return { invited: true };
  // The RPC checks the limit before deduplicating. Allow a retry of an existing invite at capacity.
  if (!error.message.includes("SESSION_FULL")) gameError(error);
  const state = await supabase.rpc("get_session_state", params);
  if (state.error) gameError(state.error);
  const session = lobby.parse(state.data);
  if (!session.isCreator) throw apiError(403, "Only the host can invite players.");
  if (session.status !== "lobby") throw apiError(409, "This session has already started.");
  if (!session.invites.includes(email)) gameError(error);
  return { invited: true };
}
