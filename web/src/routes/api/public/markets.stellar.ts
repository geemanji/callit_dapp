import { createFileRoute } from "@tanstack/react-router";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod/v4";
import { apiGet, apiHandlers, apiError } from "@/lib/api-route";
import { signStakeTerms } from "@/integrations/stellar/stake-terms.server";

export const Route = createFileRoute("/api/public/markets/stellar")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "stellarStakeTerms",
        input: z.object({ id: z.uuid() }),
        output: z.object({
          id: z.uuid(),
          closes: z.number().int(),
          count: z.number().int(),
          decision: z.number().int(),
          signature: z.string(),
        }),
        handler: async ({ input, supabase }) => {
          const db: SupabaseClient = supabase;
          const { data, error } = await db.rpc("stellar_stake_terms", { p_market: input.id });
          if (error || !data) throw apiError(404, "Market unavailable.");
          const market = z
            .object({
              closes: z.number().int(),
              count: z.number().int().min(2).max(8),
              status: z.enum(["open", "settled", "void"]),
              winner: z.number().int().nullable(),
            })
            .parse(data);
          const closed = market.closes <= Date.now() / 1000;
          if (closed === (market.status === "open"))
            throw apiError(409, "Wait for the closing time and final result.");
          const secret = process.env["STELLAR_MARKET_SIGNING_SECRET"];
          if (!secret) throw apiError(503, "XLM staking is not configured.");
          return signStakeTerms(input.id, market, secret);
        },
      }),
    ),
  },
});
