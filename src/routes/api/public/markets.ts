import { createFileRoute } from "@tanstack/react-router";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";
import { Market, TOPIC_IDS, topicName } from "@/lib/api-schemas/game";
import { apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { gameError } from "@/lib/game.server";

const Markets = z.object({ isStaff: z.boolean(), markets: z.array(Market) });

async function readMarkets(supabase: SupabaseClient<Database>) {
  const { data, error } = await supabase.rpc("list_markets");
  if (error) gameError(error);
  const raw = data as { isStaff: boolean; markets: { closesAt: string; topic: string }[] };
  return Markets.parse({
    isStaff: raw.isStaff,
    markets: raw.markets.map((market) => ({
      ...market,
      topic: topicName(market.topic),
      closesAt: new Date(market.closesAt).toISOString(),
    })),
  });
}

export const Route = createFileRoute("/api/public/markets")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listMarkets",
        summary: "Future-event questions open for calls, and the ones the player has a stake on.",
        output: Markets,
        handler: async ({ supabase }) => readMarkets(supabase),
      }),
      apiPost({
        name: "createMarket",
        summary: "Staff add a future-event question.",
        input: z.object({
          topic: z.enum(TOPIC_IDS),
          question: z.string().trim().min(8).max(200),
          options: z.array(z.string().trim().min(1).max(40)).min(2).max(4),
          closesAt: z.iso.datetime({ offset: true }),
        }),
        output: z.object({ id: z.uuid() }),
        handler: async ({ input, supabase }) => {
          const { data, error } = await supabase.rpc("create_market", {
            p_topic: input.topic,
            p_question: input.question,
            p_options: input.options,
            p_closes: input.closesAt,
          });
          if (error) gameError(error);
          return { id: data as string };
        },
      }),
    ),
  },
});
