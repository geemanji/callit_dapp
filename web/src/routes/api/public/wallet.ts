import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { gameError } from "@/lib/game.server";

export const Route = createFileRoute("/api/public/wallet")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getWallet",
        summary: "The player's balance and latest wallet activity.",
        output: z.object({
          balanceCents: z.number(),
          transactions: z.array(
            z.object({
              id: z.uuid(),
              kind: z.string(),
              amountCents: z.number(),
              note: z.string().nullable(),
              createdAt: z.iso.datetime({ offset: true }),
            }),
          ),
        }),
        handler: async ({ supabase }) => {
          const me = await supabase.rpc("get_me");
          if (me.error) gameError(me.error);
          const { data, error } = await supabase
            .from("wallet_transactions")
            .select("id, kind, amount_cents, note, created_at")
            .order("created_at", { ascending: false })
            .order("id")
            .limit(50);
          if (error) throw error;
          return {
            balanceCents: Number((me.data as { balanceCents: number }).balanceCents),
            transactions: data.map((row) => ({
              id: row.id,
              kind: row.kind,
              amountCents: row.amount_cents,
              note:
                row.kind === "deposit" && row.note?.startsWith("Paystack ")
                  ? "Paystack deposit"
                  : row.note,
              createdAt: new Date(row.created_at).toISOString(),
            })),
          };
        },
      }),
    ),
  },
});
