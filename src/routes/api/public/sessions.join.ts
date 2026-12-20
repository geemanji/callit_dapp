import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiHandlers, apiPost } from "@/lib/api-route";
import { gameError } from "@/lib/game.server";

export const Route = createFileRoute("/api/public/sessions/join")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "joinSession",
        summary: "Joins a session by its code; takes the stake when every player pays in.",
        input: z.object({ code: z.string().trim().min(4).max(12) }),
        output: z.object({ id: z.uuid() }),
        handler: async ({ input, supabase }) => {
          const { data, error } = await supabase.rpc("join_session", { p_code: input.code.replace(/[^a-zA-Z0-9]/g, "") });
          if (error) gameError(error);
          return { id: data as string };
        },
      }),
    ),
  },
});
