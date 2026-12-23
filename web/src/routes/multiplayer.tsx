import { createFileRoute } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { Player, Status, Stake, Topic, useRead, useAction } from "@/player/ui";
import { withInput } from "@/player/client";
import { useWallet } from "@/player/assets";
import type { SessionState } from "@/lib/api-schemas/game";
export const Route = createFileRoute("/multiplayer")({
  component: () => (
    <Player title="Multiplayer">
      <Sessions />
    </Player>
  ),
});
type Preview = {
  id: string;
  code: string;
  topic: string;
  funding: string;
  stakeCents: number;
  hostName: string;
  joined: boolean;
  players: number;
  status: string;
};
function Sessions() {
  const { money, request, cents } = useWallet();
  const [id, open] = useState(""),
    [preview, show] = useState<Preview>();
  const list = useRead<{
    sessions: {
      id: string;
      topic: string;
      status: string;
      players: number;
      potCents: number;
      code: string;
    }[];
    invites: { code: string; topic: string; hostName: string }[];
  }>("sessions");
  const action = useAction();
  function inspect(code: string) {
    show(undefined);
    action.mutate(async () => {
      show(await request<Preview>(withInput("sessions/preview", { code })));
    });
  }
  if (id)
    return (
      <Room
        id={id}
        close={() => {
          open("");
          show(undefined);
          void list.refetch();
        }}
      />
    );
  return (
    <>
      <Status state={action} />
      <div className="grid-cards">
        <article>
          <h2>Create session</h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const data = new FormData(e.currentTarget);
              action.mutate(async () => {
                open(
                  (
                    await request<{ id: string }>("sessions", {
                      topic: data.get("topic"),
                      stakeCents: cents(data),
                      funding: data.get("funding"),
                    })
                  ).id,
                );
              });
            }}
          >
            <Topic />
            <Stake />
            <label>
              Funding
              <select name="funding">
                <option value="each">Each player pays</option>
                <option value="creator">I fund the pot</option>
              </select>
            </label>
            <button disabled={action.isPending}>Create session</button>
          </form>
        </article>
        <article>
          <h2>Join session</h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              inspect(String(new FormData(e.currentTarget).get("code")).trim());
            }}
          >
            <label>
              Invite code
              <input
                name="code"
                required
                minLength={4}
                maxLength={20}
                onChange={() => show(undefined)}
              />
            </label>
            <button className="secondary" disabled={action.isPending}>
              Preview
            </button>
          </form>
          {list.data?.invites.map((invite) => (
            <button
              key={invite.code}
              className="secondary"
              disabled={action.isPending}
              onClick={() => inspect(invite.code)}
            >
              {invite.hostName} invited you · {invite.topic}
            </button>
          ))}
          {preview && (
            <>
              <p>
                {preview.hostName} · {preview.topic} · {preview.players} players · {preview.code}
              </p>
              <p>
                {preview.funding === "each" ? "Stake per player" : "Host funded"} ·{" "}
                {money(preview.stakeCents)}
              </p>
              <button
                disabled={action.isPending || (!preview.joined && preview.status !== "lobby")}
                onClick={() =>
                  action.mutate(async () => {
                    open(
                      preview.joined
                        ? preview.id
                        : (await request<{ id: string }>("sessions/join", { code: preview.code }))
                            .id,
                    );
                  })
                }
              >
                {preview.joined ? "Open session" : "Join session"}
              </button>
            </>
          )}
        </article>
      </div>
      <article>
        <h2>Your sessions</h2>
        <Status state={list} />
        {list.data?.sessions.length === 0 && <p>Your sessions will appear here.</p>}
        {list.data?.sessions.map((s) => (
          <button className="secondary row" key={s.id} onClick={() => open(s.id)}>
            <span>
              {s.topic} · {s.code}
            </span>
            <span>
              {s.players} players · {money(s.potCents)} · {s.status}
            </span>
          </button>
        ))}
      </article>
    </>
  );
}
function Room({ id, close }: { id: string; close: () => void }) {
  const { money, request, setLocked } = useWallet();
  useEffect(() => {
    setLocked(true);
    return () => setLocked(false);
  }, [setLocked]);
  const path = "sessions/" + encodeURIComponent(id);
  const room = useRead<typeof SessionState._output>(path, 2000),
    action = useAction();
  const s = room.data,
    q = s?.question;
  const [notice, setNotice] = useState("");
  const [answered, setAnswered] = useState<number>();
  useEffect(() => {
    if (!q || q.secondsLeft > 0 || answered === q.index || action.isPending || action.error) return;
    action.mutate(async () => {
      await request(path + "/answer", { index: q.index, pickedIndex: null });
      setAnswered(q.index);
      setNotice("Time’s up.");
    });
  }, [q, answered, action.isPending, action.error, action.mutate, path]);
  return (
    <>
      <div>
        <button onClick={close} className="secondary">
          ← Your sessions
        </button>
      </div>
      <Status state={room} />
      <Status state={action} />
      {s && (
        <div className="grid-cards">
          <article>
            <div className="row">
              <h2>
                {s.topic} · {s.status}
              </h2>
              <strong>Pot {money(s.potCents)}</strong>
            </div>
            {s.status === "lobby" && (
              <>
                <p>
                  Invite code <strong>{s.code}</strong> · {money(s.stakeCents)} ·{" "}
                  {s.funding === "each" ? "Each player pays" : "Host funded"}
                </p>
                {s.isCreator ? (
                  <>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const email = new FormData(e.currentTarget).get("email");
                        action.mutate(async () => {
                          await request(path + "/invites", { email });
                          setNotice("Invite sent.");
                        });
                      }}
                    >
                      <label>
                        Invite by email
                        <input required type="email" name="email" />
                      </label>
                      <button className="secondary" disabled={action.isPending}>
                        Invite
                      </button>
                    </form>
                    <button
                      disabled={action.isPending || s.players.length < 2}
                      onClick={() =>
                        action.mutate(async () => {
                          await request(path + "/start", {});
                          setNotice("");
                        })
                      }
                    >
                      Start session
                    </button>
                  </>
                ) : (
                  <p>Waiting for the host to start.</p>
                )}
                <button
                  className="secondary"
                  disabled={action.isPending}
                  onClick={() => {
                    if (confirm(s.isCreator ? "Cancel this session?" : "Leave this session?"))
                      action.mutate(async () => {
                        await request(path + "/leave", {});
                        close();
                      });
                  }}
                >
                  {s.isCreator ? "Cancel session" : "Leave session"}
                </button>
              </>
            )}
            {s.status === "live" &&
              (q ? (
                <>
                  <p>
                    Question {q.index + 1} of {s.questionCount} · {q.secondsLeft}s
                  </p>
                  <h2>{q.question}</h2>
                  {q.secondsLeft <= 0 && action.error && (
                    <button onClick={() => action.reset()}>Retry timeout</button>
                  )}
                  {q.options.map((o, i) => (
                    <button
                      key={i}
                      className="secondary"
                      disabled={action.isPending || answered === q.index || q.secondsLeft <= 0}
                      onClick={() =>
                        action.mutate(async () => {
                          const result = await request<{ correct: boolean; correctIndex: number }>(
                            path + "/answer",
                            { index: q.index, pickedIndex: i },
                          );
                          setAnswered(q.index);
                          setNotice(
                            result.correct
                              ? "Correct!"
                              : "Correct answer · " + q.options[result.correctIndex],
                          );
                        })
                      }
                    >
                      {o}
                    </button>
                  ))}
                </>
              ) : (
                <p>Waiting for the other players…</p>
              ))}
            {notice && <p role="status">{notice}</p>}
          </article>
          <article>
            <h2>{s.status === "finished" ? "Final scores" : "Players"}</h2>
            {s.players.map((p, i) => (
              <div className="row" key={i}>
                <span>
                  {p.name}
                  {p.isHost ? " · host" : ""}
                  {p.isMe ? " (you)" : ""}
                </span>
                <strong>
                  {p.score} pts {p.payoutCents > 0 && money(p.payoutCents)}
                </strong>
              </div>
            ))}
          </article>
        </div>
      )}
    </>
  );
}
