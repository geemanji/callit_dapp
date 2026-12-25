import { useCallback, useEffect, useState } from "react";
import type { Round } from "@/lib/api-schemas/game";
import { useWallet } from "@/hooks/useWallet";
import { useAction } from "./usePlayer";
type Result = { status: string; correctIndex: number; payoutCents: number; balanceCents: number };
export function useQuiz() {
  const { money, request, cents, setLocked } = useWallet();
  const [round, setRound] = useState<typeof Round._output>(),
    [end, setEnd] = useState(0),
    [left, setLeft] = useState(0),
    [result, setResult] = useState<Result>();
  const action = useAction();
  useEffect(() => {
    setLocked(Boolean(round && !result));
    return () => setLocked(false);
  }, [round, result, setLocked]);
  const { mutate, isPending } = action;
  const answer = useCallback(
    (pickedIndex: number | null) => {
      if (round && !result && !isPending)
        mutate(async () => {
          setResult(await request<Result>("rounds/" + round.id + "/answer", { pickedIndex }));
        });
    },
    [round, result, isPending, mutate, request],
  );
  useEffect(() => {
    if (!end || result) return;
    const timer = setInterval(
      () => setLeft(Math.max(0, Math.ceil((end - Date.now()) / 1000))),
      200,
    );
    return () => clearInterval(timer);
  }, [end, result]);
  useEffect(() => {
    if (round && left === 0 && !result && !action.isPending && !action.error) answer(null);
  }, [round, left, result, action.isPending, action.error, answer]);
  function start(data: FormData) {
    action.mutate(async () => {
      const next = await request<typeof Round._output>("rounds", {
        topic: data.get("topic"),
        stakeCents: cents(data),
      });
      setLeft(next.seconds);
      setEnd(Date.now() + next.seconds * 1000);
      setRound(next);
    });
  }
  function reset() {
    setEnd(0);
    setRound(undefined);
    setResult(undefined);
  }
  function pick(index: number | null) {
    answer(Date.now() < end ? index : null);
  }
  return { round, result, action, pick, left, money, start, reset };
}
