import { useEffect, useRef, useState } from "react";
import { View } from "react-native";

import { QuestionView } from "@/components/QuestionView";
import { Card } from "@/components/ui/Card";
import { Text } from "@/components/ui/Text";
import { answerSessionQuestion, getSession, type GetSessionOutput } from "@/lib/api.gen";
import { apiErrorText } from "@/lib/session";
import { cn } from "@/lib/utils";

interface SessionQuestionProps {
  /** The live session as `getSession` first returned it (or as the lobby's start left it). */
  session: GetSessionOutput;
  /**
   * Reports every refreshed snapshot so the parent can navigate on `session.status`
   * (lobby → live → finished) once the multiplayer screen wires the flow.
   */
  onSessionChange?: (session: GetSessionOutput) => void;
}

// The spec keeps live sessions on polling; Supabase Realtime is a later enhancement.
const POLL_MS = 2000;

/**
 * Live session play (Requirement 3.8): the group's scoreboard plus the current question through the
 * shared QuestionView. Answering or letting the clock run out calls `answerSessionQuestion`; a poll
 * of `getSession` then advances to the next question (a fresh QuestionView keyed by question index)
 * and keeps the scores current. Failures land inline; a failed poll keeps the last snapshot.
 */
export function SessionQuestion({ session, onSessionChange }: SessionQuestionProps) {
  const [current, setCurrent] = useState<GetSessionOutput>(session);
  const [answeredIndex, setAnsweredIndex] = useState<number | null>(null);
  const [answering, setAnswering] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // The parent may hand us a different session. Snapshot refreshes of the same session id keep the
  // answered state untouched — only switching sessions resets the live flow.
  const sessionRef = useRef(session);
  useEffect(() => {
    if (sessionRef.current.id === session.id) return;
    sessionRef.current = session;
    setCurrent(session);
    setAnsweredIndex(null);
    setError(null);
  }, [session]);

  // Keep the latest callback without restarting the polling interval on every render.
  const onSessionChangeRef = useRef(onSessionChange);
  onSessionChangeRef.current = onSessionChange;

  useEffect(() => {
    let cancelled = false;
    let inFlight = false;
    const poll = async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        const next = await getSession({ id: session.id });
        if (cancelled) return;
        setCurrent(next);
        onSessionChangeRef.current?.(next);
      } catch {
        // Keep the last snapshot; the next tick retries.
      } finally {
        inFlight = false;
      }
    };
    const interval = setInterval(() => void poll(), POLL_MS);
    void poll();
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [session.id]);

  const question = current.question;

  // A new question index clears the answered state so the next QuestionView starts fresh.
  useEffect(() => {
    setAnsweredIndex(null);
    setError(null);
  }, [question?.index]);

  async function handleAnswer(pickedIndex: number | null): Promise<void> {
    if (question === null || answeredIndex === question.index || answering) return;
    setAnsweredIndex(question.index);
    setAnswering(true);
    setError(null);
    try {
      await answerSessionQuestion({ id: current.id, index: question.index, pickedIndex });
    } catch (caught) {
      setError(apiErrorText(caught, "Your call didn't send — hold on for the next question."));
      setAnsweredIndex(null);
    } finally {
      setAnswering(false);
    }
  }

  return (
    <View className="flex-1 gap-group px-margin" accessibilityLabel="Live session">
      <View className="gap-stack" accessibilityLabel="Scores">
        <Text variant="subtitle">Scores</Text>
        {current.players.map((player, index) => (
          <Card
            key={`${player.name}:${index}`}
            className="flex-row items-center justify-between gap-stack px-inset py-item"
          >
            <Text className={cn("text-base", player.isMe && "font-semibold text-primary")}>
              {player.name}
            </Text>
            <View className="flex-row gap-stack">
              {player.isHost ? <Text variant="caption">Host</Text> : null}
              <Text variant="caption">{player.score} correct</Text>
            </View>
          </Card>
        ))}
      </View>

      {current.finished || question === null ? (
        <Card className="flex-1 items-center justify-center gap-stack p-margin">
          <Text variant="title" className="text-center">
            {current.finished ? "The session is settling" : "Waiting for the next call"}
          </Text>
          <Text variant="caption" className="text-center">
            {current.finished
              ? "Final scores are on their way."
              : answeredIndex !== null
                ? "Locked in — hold on while the rest of the group calls it."
                : "The next question lands for everyone at once."}
          </Text>
        </Card>
      ) : (
        <>
          <Text variant="caption" className="text-center">
            Question {question.index + 1} of {current.questionCount}
          </Text>
          {/* A fresh question index mounts a fresh QuestionView so its clock restarts. */}
          <QuestionView
            key={`${current.id}:${question.index}`}
            question={question.question}
            options={question.options}
            secondsLeft={question.secondsLeft}
            onAnswer={(index) => void handleAnswer(index)}
          />
        </>
      )}

      {error !== null ? <Text className="text-destructive">{error}</Text> : null}
    </View>
  );
}
