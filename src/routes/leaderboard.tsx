import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { withInput } from "@/player/client";
import { useWallet } from "@/player/assets";
import { Player, Status, useRead } from "@/player/ui";
export const Route = createFileRoute("/leaderboard")({
  component: () => (
    <Player title="Leaderboard">
      <Rankings />
    </Player>
  ),
});
function Rankings() {
  const { money } = useWallet();
  const [period, change] = useState("week");
  const board = useRead<{
    entries: {
      rank: number;
      name: string;
      wonCents: number;
      played: number;
      correct: number;
      isMe: boolean;
    }[];
  }>(withInput("leaderboard", { period }));
  return (
    <>
      <div className="chips">
        {["week", "all"].map((p) => (
          <button key={p} aria-pressed={p === period} onClick={() => change(p)}>
            {p === "week" ? "Weekly" : "All time"}
          </button>
        ))}
      </div>
      <article>
        <Status state={board} />
        {board.data?.entries.length === 0 && <p>No calls yet for this period.</p>}
        {board.data?.entries.map((e, i) => (
          <div key={i} className={"row result" + (e.isMe ? " accent" : "")}>
            <div>
              #{e.rank}　{e.name}
              {e.isMe ? " (you)" : ""}
              <p>
                {e.correct} correct · {e.played} played
              </p>
            </div>
            <strong>{money(e.wonCents)}</strong>
          </div>
        ))}
      </article>
    </>
  );
}
