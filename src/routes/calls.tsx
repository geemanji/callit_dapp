import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import type { Round } from "@/lib/api-schemas/game";
import { useWallet } from "@/player/assets";
import { Player, Status, Stake, Topic, useAction } from "@/player/ui";
import { Markets } from "@/player/markets";
export const Route = createFileRoute("/calls")({
  component: () => (
    <Player title="Calls">
      <Quiz />
      <Markets />
    </Player>
  ),
});
type Result = { status: string; correctIndex: number; payoutCents: number; balanceCents: number };
function Quiz() {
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
  const answer = (pickedIndex: number | null) => {
    if (round && !result && !action.isPending)
      action.mutate(async () => {
        setResult(await request<Result>("rounds/" + round.id + "/answer", { pickedIndex }));
      });
  };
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
  }, [round, left, result, action.isPending, action.error]);
  return (
    <article>
      <h2>Quiz call</h2>
      <Status state={action} />
      {!round ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            action.mutate(async () => {
              const next = await request<typeof Round._output>("rounds", {
                topic: data.get("topic"),
                stakeCents: cents(data),
              });
              setLeft(next.seconds);
              setEnd(Date.now() + next.seconds * 1000);
              setRound(next);
            });
          }}
        >
          <div className="grid-cards">
            <Topic />
            <Stake />
          </div>
          <button disabled={action.isPending}>Make your call</button>
        </form>
      ) : (
        <>
          <p>
            {round.topic} · {money(round.stakeCents)} · {round.multiplier}×
          </p>
          <h2>{round.question}</h2>
          {result ? (
            <>
              <strong>
                {result.status} · Paid {money(result.payoutCents)}
              </strong>
              <p>Correct answer · {round.options[result.correctIndex]}</p>
              <button
                onClick={() => {
                  setEnd(0);
                  setRound(undefined);
                  setResult(undefined);
                }}
              >
                Play again
              </button>
            </>
          ) : (
            <>
              <strong>{left}s remaining</strong>
              {round.options.map((option, i) => (
                <button
                  key={i}
                  className="secondary"
                  disabled={left === 0 || action.isPending}
                  onClick={() => answer(Date.now() < end ? i : null)}
                >
                  {option}
                </button>
              ))}
              {left === 0 && action.error && (
                <button onClick={() => answer(null)}>Retry result</button>
              )}
            </>
          )}
        </>
      )}
    </article>
  );
}
