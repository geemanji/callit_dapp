import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiHandlers, apiPost } from "@/lib/api-route";
import { gameError } from "@/lib/game.server";

export const Route = createFileRoute("/api/public/sessions/$id/invites")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "inviteToSession",
        summary: "The creator invites someone by email; the invite shows in callit when they sign in with that address.",
        input: z.object({ id: z.uuid(), email: z.email().max(200) }),
        output: z.object({ invited: z.boolean() }),
        handler: async ({ input, supabase }) => {
          const { error } = await supabase.rpc("add_session_invite", { p_session: input.id, p_email: input.email });
          if (error) gameError(error);
          return { invited: true };
        },
      }),
    ),
  },
});
