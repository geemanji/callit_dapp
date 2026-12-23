import { createFileRoute } from "@tanstack/react-router";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";
import { Me, TOPIC_IDS, TOPICS } from "@/lib/api-schemas/game";
import { apiGet, apiHandlers, apiPatch, withoutUndefined } from "@/lib/api-route";
import { gameError } from "@/lib/game.server";

async function readMe(supabase: SupabaseClient<Database>) {
  const { data, error } = await supabase.rpc("get_me");
  if (error) gameError(error);
  return Me.parse({ ...(data as object), topicCatalog: TOPICS });
}

export const Route = createFileRoute("/api/public/me")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getMe",
        summary: "The signed-in player's profile, balance and totals.",
        output: Me,
        handler: async ({ supabase }) => readMe(supabase),
      }),
      apiPatch({
        name: "updateProfile",
        summary: "Changes the player's display name or favourite topics.",
        input: z.object({
          displayName: z.string().trim().min(2).max(24).optional(),
          topics: z.array(z.enum(TOPIC_IDS)).max(TOPIC_IDS.length).optional(),
        }),
        output: Me,
        handler: async ({ input, supabase, userId }) => {
          await readMe(supabase);
          const changes = withoutUndefined({ display_name: input.displayName, topics: input.topics });
          if (Object.keys(changes).length) {
            const { error } = await supabase.from("profiles").update(changes).eq("id", userId);
            if (error) throw error;
          }
          return readMe(supabase);
        },
      }),
    ),
  },
});
