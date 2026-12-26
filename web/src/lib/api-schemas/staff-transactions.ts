import { z } from "zod/v4";

export const transactionFilter = z.enum(["ledger", "deposit", "withdrawal", "pending"]);
export const transactionPage = z.object({
  rows: z.array(
    z.object({
      id: z.string(),
      player: z.string(),
      playerId: z.string(),
      note: z.string().nullable(),
      kind: z.string(),
      amountKobo: z.number().int(),
      createdAt: z.string(),
      reference: z.string().nullable(),
    }),
  ),
  hasMore: z.boolean(),
  domain: z.enum(["test", "live"]).nullable(),
});
