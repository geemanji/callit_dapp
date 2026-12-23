import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { SessionState } from "@/lib/api-schemas/game";
import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { gameError } from "@/lib/game.server";

export const Route = createFileRoute("/api/public/sessions/$id/start")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "startSession",
        summary: "The creator starts the session: questions on its topic are written and every player's clock can begin.",
        input: z.object({ id: z.uuid() }),
        output: z.object({ started: z.boolean() }),
        handler: async ({ input, supabase, userId }) => {
          const { data, error } = await supabase.rpc("get_session_state", { p_session: input.id });
          if (error) gameError(error);
          const state = SessionState.parse(data);
          if (!state.isCreator) throw apiError(403, "Only the person who created the session can start it.");
          if (state.status !== "lobby") throw apiError(409, "This session has already started.");
          if (state.players.length < 2) throw apiError(409, "A session needs at least two players to start.");
          const { generateQuestions } = await import("@/lib/questions.server");
          let questions;
          try {
            questions = await generateQuestions(state.topic, 5);
            if (questions.length < 3) throw new Error("Too few questions");
          } catch (problem) {
            console.error("Session question generation failed", problem);
            throw apiError(409, "We couldn't write the questions just now. Try starting again.");
          }
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const begun = await supabaseAdmin.rpc("begin_session", {
            p_session: input.id,
            p_user: userId,
            p_questions: questions.map(({ question, options, correctIndex }) => ({ question, options, correctIndex })),
          });
          if (begun.error) gameError(begun.error);
          return { started: true };
        },
      }),
    ),
  },
});
