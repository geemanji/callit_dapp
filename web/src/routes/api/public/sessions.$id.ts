import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { SessionState } from "@/lib/api-schemas/game";
import { apiGet, apiHandlers } from "@/lib/api-route";
import { gameError } from "@/lib/game.server";

export const Route = createFileRoute("/api/public/sessions/$id")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getSession",
        summary: "A session as one of its players sees it; while it is live this also deals their next question.",
        input: z.object({ id: z.uuid() }),
        output: SessionState,
        handler: async ({ input, supabase }) => {
          const { data, error } = await supabase.rpc("get_session_state", { p_session: input.id });
          if (error) gameError(error);
          return SessionState.parse(data);
        },
      }),
    ),
  },
});
