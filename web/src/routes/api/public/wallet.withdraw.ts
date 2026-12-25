import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiGet, apiHandlers, apiPost } from "@/lib/api-route";

const status = z.enum(["pending", "success", "failed", "reversed"]);

export const Route = createFileRoute("/api/public/wallet/withdraw")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "withdrawalOptions",
        output: z.object({
          banks: z.array(z.object({ name: z.string(), code: z.string() })),
          domain: z.enum(["test", "live"]),
          latest: z.object({ reference: z.string(), amountCents: z.number(), status }).nullable(),
        }),
        handler: async ({ userId }) => {
          const { options } = await import("@/integrations/paystack/withdrawal.server");
          return options(userId);
        },
      }),
      apiPost({
        name: "withdrawFunds",
        input: z.object({
          amountCents: z.number().int().min(50000).max(100000000),
          bankCode: z
            .string()
            .regex(/^\d{2,10}$/)
            .optional(),
          accountNumber: z
            .string()
            .regex(/^\d{10}$/)
            .optional(),
          reference: z
            .string()
            .regex(/^wd-[a-f0-9-]{36}$/)
            .optional(),
        }),
        output: z.object({
          balanceCents: z.number(),
          reference: z.string(),
          accountName: z.string().optional(),
          status: z.enum(["review", "pending", "success", "failed", "reversed"]),
        }),
        handler: async ({ input, userId }) => {
          const { withdraw } = await import("@/integrations/paystack/withdrawal.server");
          return withdraw(userId, input);
        },
      }),
    ),
  },
});
