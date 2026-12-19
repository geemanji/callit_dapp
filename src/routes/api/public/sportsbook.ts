import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";

export const Route = createFileRoute("/api/public/sportsbook")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "openSportsbook",
        summary: "A link that opens Hub88's sportsbook for the signed-in player.",
        output: z.object({
          // False while the Hub88 keys are not saved or the operator has no sportsbook enabled.
          connected: z.boolean(),
          url: z.url().nullable(),
          // True when bets use Hub88's practice money and never touch a balance.
          practice: z.boolean(),
        }),
        handler: async ({ request }) => {
          const { Hub88Error, hub88Config, practiceSportsbookUrl, sportsbookGameCode } = await import(
            "@/lib/hub88.server"
          );
          const config = hub88Config();
          if (!config) return { connected: false, url: null, practice: true };
          try {
            const gameCode = await sportsbookGameCode(config);
            if (!gameCode) return { connected: false, url: null, practice: true };
            const lobbyUrl = process.env["LOVABLE_SITE_URL"] || new URL(request.url).origin;
            return { connected: true, url: await practiceSportsbookUrl(config, gameCode, lobbyUrl), practice: true };
          } catch (error) {
            if (error instanceof Hub88Error) console.error("Hub88 request failed", error.status, error.detail);
            else console.error("Hub88 request failed", error);
            throw apiError(502, "The sportsbook could not be opened");
          }
        },
      }),
    ),
  },
});
