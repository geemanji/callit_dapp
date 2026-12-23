import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { gameError } from "@/lib/game.server";

const Preview = z.object({
  id: z.uuid(),
  code: z.string(),
  topic: z.string(),
  stakeCents: z.number(),
  funding: z.enum(["creator", "each"]),
  status: z.enum(["lobby", "live", "finished", "cancelled"]),
  hostName: z.string(),
  players: z.number(),
  joined: z.boolean(),
});

export const Route = createFileRoute("/api/public/sessions/preview")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "previewSession",
        summary: "What a session costs and who hosts it, shown before a player joins by code.",
        input: z.object({ code: z.string().trim().min(4).max(20) }),
        output: Preview,
        handler: async ({ input, supabase }) => {
          const { data, error } = await supabase.rpc("peek_session", { p_code: input.code.replace(/[^a-zA-Z0-9]/g, "") });
          if (error) gameError(error);
          return Preview.parse(data);
        },
      }),
    ),
  },
});
