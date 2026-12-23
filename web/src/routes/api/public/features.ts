import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiGet, apiHandlers } from "@/lib/api-route";

export const Route = createFileRoute("/api/public/features")(
  {
    server: {
      handlers: apiHandlers(
        apiGet({
          name: "getFeatureFlags",
          summary: "All feature flags (public — no auth required).",
          output: z.object({ flags: z.record(z.string(), z.boolean()) }),
          public: true,
          handler: async ({ supabase }) => {
            try {
              const { data, error } = await supabase
                .from("feature_flags")
                .select("name, enabled");
              if (error) {
                // Table may not exist yet (migration not applied) — return empty gracefully.
                console.warn("[features] feature_flags table not ready:", error.message);
                return { flags: {} };
              }
              const flags: Record<string, boolean> = {};
              for (const row of data ?? []) {
                flags[row.name] = row.enabled;
              }
              return { flags };
            } catch {
              return { flags: {} };
            }
          },
        }),
      ),
    },
  },
);
