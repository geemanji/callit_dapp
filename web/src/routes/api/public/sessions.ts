import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { StakeCents } from "@/lib/api-schemas/game";
import { apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { gameError } from "@/lib/game.server";

const Sessions = z.object({
  publicRooms: z
    .array(
      z.object({
        code: z.string(),
        topic: z.string(),
        hostName: z.string(),
        players: z.number(),
        stakeCents: z.number(),
        funding: z.enum(["creator", "each"]),
      }),
    )
    .optional(),
  sessions: z.array(
    z.object({
      id: z.uuid(),
      code: z.string(),
      topic: z.string(),
      stakeCents: z.number(),
      funding: z.enum(["creator", "each"]),
      status: z.enum(["lobby", "live", "finished"]),
      potCents: z.number(),
      players: z.number(),
      isCreator: z.boolean(),
      payoutCents: z.number(),
    }),
  ),
  invites: z.array(
    z.object({
      code: z.string(),
      topic: z.string(),
      stakeCents: z.number(),
      funding: z.enum(["creator", "each"]),
      hostName: z.string(),
    }),
  ),
});

export const Route = createFileRoute("/api/public/sessions")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listSessions",
        summary: "Sessions the player is in, and sessions they have been invited to by email.",
        output: Sessions,
        handler: async ({ supabase }) => {
          const { data, error } = await supabase.rpc("list_player_rooms");
          if (error) gameError(error);
          return Sessions.parse(data);
        },
      }),
      apiPost({
        name: "createSession",
        summary: "Opens a session and takes the stake from the creator's wallet.",
        input: z.object({
          topic: z.string().trim().min(2).max(60),
          stakeCents: StakeCents,
          publicRoom: z.boolean().optional(),
          funding: z.enum(["creator", "each"]),
        }),
        output: z.object({ id: z.uuid() }),
        handler: async ({ input, supabase }) => {
          const { data, error } = await supabase.rpc(
            input.publicRoom ? "create_public_room" : "create_session",
            {
              p_topic: input.topic,
              p_stake: input.stakeCents,
              p_funding: input.funding,
            },
          );
          if (error) gameError(error);
          return { id: data as string };
        },
      }),
    ),
  },
});
