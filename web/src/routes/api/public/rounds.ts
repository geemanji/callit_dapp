import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { Round, StakeCents, TOPIC_IDS, topicName } from "@/lib/api-schemas/game";
import { apiError, apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { gameError } from "@/lib/game.server";

export const Route = createFileRoute("/api/public/rounds")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listRounds",
        summary: "The player's latest quiz calls.",
        output: z.object({
          rounds: z.array(
            z.object({
              id: z.uuid(),
              topic: z.string(),
              stakeCents: z.number(),
              status: z.enum(["open", "won", "lost"]),
              payoutCents: z.number(),
              startedAt: z.iso.datetime({ offset: true }),
            }),
          ),
        }),
        handler: async ({ supabase }) => {
          const { data, error } = await supabase
            .from("predictions")
            .select("id, topic, stake_cents, status, payout_cents, started_at")
            .order("started_at", { ascending: false })
            .order("id")
            .limit(20);
          if (error) throw error;
          return {
            rounds: data.map((row) => ({
              id: row.id,
              topic: topicName(row.topic),
              stakeCents: row.stake_cents,
              status: row.status === "won" ? ("won" as const) : row.status === "open" ? ("open" as const) : ("lost" as const),
              payoutCents: row.payout_cents,
              startedAt: new Date(row.started_at).toISOString(),
            })),
          };
        },
      }),
      apiPost({
        name: "startRound",
        summary: "Takes the stake and deals one unseen question on the topic; the clock starts now.",
        input: z.object({ topic: z.enum(TOPIC_IDS), stakeCents: StakeCents }),
        output: Round,
        handler: async ({ input, supabase, userId }) => {
          const deal = async () => {
            const { data, error } = await supabase.rpc("start_round", { p_topic: input.topic, p_stake: input.stakeCents });
            if (error) gameError(error);
            return data;
          };
          let round = await deal();
          if (!round) {
            // The player has seen every question on this topic: write new ones, then deal again.
            const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
            const { generateQuestions } = await import("@/lib/questions.server");
            const { data: seen } = await supabaseAdmin
              .from("questions")
              .select("body")
              .eq("topic", input.topic)
              .order("created_at", { ascending: false })
              .limit(40);
            try {
              const fresh = await generateQuestions(topicName(input.topic), 8, (seen ?? []).map((row) => row.body));
              const { error } = await supabaseAdmin.from("questions").insert(
                fresh.map((item) => ({
                  topic: input.topic,
                  body: item.question,
                  options: item.options,
                  correct_index: item.correctIndex,
                  difficulty: item.difficulty,
                })),
              );
              if (error) throw error;
            } catch (error) {
              console.error("Question generation failed for", userId, error);
              throw apiError(409, "We couldn't get a new question just now. Nothing was taken from your wallet.");
            }
            round = await deal();
          }
          if (!round) throw apiError(409, "We couldn't get a new question just now. Nothing was taken from your wallet.");
          const parsed = Round.parse(round);
          return { ...parsed, topic: topicName(parsed.topic) };
        },
      }),
    ),
  },
});
