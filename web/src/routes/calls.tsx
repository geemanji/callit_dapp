import { useQuiz } from "@/hooks/useQuiz";
import { createFileRoute } from "@tanstack/react-router";

import { Player, CurrencyGuard, Status, Stake, Topic } from "@/player/ui";
export const Route = createFileRoute("/calls")({
  component: () => (
    <Player title="Calls">
      <CurrencyGuard>
        <Quiz />
      </CurrencyGuard>
    </Player>
  ),
});

function Quiz() {
  const { round, result, action, pick, left, money, start, reset } = useQuiz();
  return (
    <article>
      <h2>Quiz call</h2>
      <Status state={action} />
      {!round ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            start(data);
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
                  reset();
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
                  onClick={() => pick(i)}
                >
                  {option}
                </button>
              ))}
              {left === 0 && action.error && (
                <button onClick={() => pick(null)}>Retry result</button>
              )}
            </>
          )}
        </>
      )}
    </article>
  );
}
