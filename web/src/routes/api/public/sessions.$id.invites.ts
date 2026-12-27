import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiHandlers, apiPost } from "@/lib/api-route";
import { invitePlayer } from "@/lib/session-invite.server";

export const Route = createFileRoute("/api/public/sessions/$id/invites")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "inviteToSession",
        summary:
          "The creator invites someone by email; the invite shows in callit when they sign in with that address.",
        input: z.object({ id: z.uuid(), email: z.email().max(200) }),
        output: z.object({ invited: z.boolean(), emailSent: z.boolean().optional() }),
        handler: invitePlayer,
      }),
    ),
  },
});
