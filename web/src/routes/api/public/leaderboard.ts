import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { gameError } from "@/lib/game.server";

const Entries = z.array(
  z.object({
    rank: z.number(),
    name: z.string(),
    wonCents: z.number(),
    correct: z.number(),
    played: z.number(),
    isMe: z.boolean(),
  }),
);

export const Route = createFileRoute("/api/public/leaderboard")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getLeaderboard",
        summary: "Players ranked by what their calls have won, this week or all time.",
        input: z.object({ period: z.enum(["week", "all"]) }),
        output: z.object({ entries: Entries }),
        handler: async ({ input, supabase }) => {
          const { data, error } = await supabase.rpc("get_leaderboard", { p_days: input.period === "week" ? 7 : 36500 });
          if (error) gameError(error);
          return { entries: Entries.parse(data) };
        },
      }),
    ),
  },
});
