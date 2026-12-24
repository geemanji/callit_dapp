import { createFileRoute } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { Copy, Trophy, Users } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { Player, Status, Stake, Topic, useRead, useAction } from "@/player/ui";
import { withInput } from "@/player/client";
import { useWallet } from "@/player/assets";
import type { SessionState } from "@/lib/api-schemas/game";
export const Route = createFileRoute("/multiplayer")({
  component: () => (
    <Player title="Multiplayer">
      <WalletSessions />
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
function WalletSessions() {
  const { asset } = useWallet();
  return <Sessions key={asset.id} />;
}
function Sessions() {
  const { money, request, cents, setLocked } = useWallet();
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
      payoutCents: number;
      isCreator: boolean;
    }[];
    invites: { code: string; topic: string; hostName: string }[];
  }>("sessions", id ? false : 10000);
  const action = useAction();
  useEffect(() => {
    setLocked(action.isPending || Boolean(id));
    return () => setLocked(false);
  }, [action.isPending, id, setLocked]);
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
      <p>
        Challenge friends to a timed quiz. Highest score wins the pot. Speed breaks ties, and exact
        ties split the pot.
      </p>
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
            <small>
              Your wallet is charged when you create the lobby. At least two players are needed to
              start.
            </small>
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
                disabled={action.isPending}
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
          {!!list.data?.invites.length && <h3>Invitations</h3>}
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
                {preview.funding === "each" ? "Stake per player" : "Free to join · Host funded"} ·{" "}
                {money(preview.stakeCents)}
              </p>
              {!preview.joined && preview.status !== "lobby" && (
                <p>This session is closed to new players.</p>
              )}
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
          <button
            className="secondary row"
            key={s.id}
            disabled={action.isPending}
            onClick={() => open(s.id)}
          >
            <span>
              {s.topic} · {s.code} {s.isCreator && "· Host"}
            </span>
            <span>
              {s.players} players · Pot {money(s.potCents)} · {s.status}
            </span>
            <span className="accent">
              {s.status === "finished"
                ? s.payoutCents > 0
                  ? "Won " + money(s.payoutCents)
                  : "View results"
                : s.status === "live"
                  ? "Resume"
                  : "Open lobby"}
            </span>
          </button>
        ))}
      </article>
    </>
  );
}
function Room({ id, close }: { id: string; close: () => void }) {
  const { money, request, asset } = useWallet();
  const client = useQueryClient();
  const path = "sessions/" + encodeURIComponent(id);
  const [ended, setEnded] = useState(false);
  const room = useRead<typeof SessionState._output>(path, ended ? false : 2000),
    action = useAction();
  const s = room.data,
    q = s?.question;
  const [notice, setNotice] = useState("");
  const [answered, setAnswered] = useState<number>();
  const [now, setNow] = useState(Date.now);
  const deadline = room.dataUpdatedAt + (q?.secondsLeft ?? 0) * 1000;
  const left = Math.max(0, Math.ceil((deadline - Math.max(now, room.dataUpdatedAt)) / 1000));
  useEffect(() => {
    if (!q) return;
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, [q]);
  useEffect(() => {
    if (s?.status !== "finished" && s?.status !== "cancelled") return;
    setEnded(true);
    void client.invalidateQueries({ queryKey: ["player", asset.id, "me"] });
  }, [s?.status, client, asset.id]);
  useEffect(() => {
    if (!q || left > 0 || answered === q.index || action.isPending || action.error) return;
    action.mutate(async () => {
      await request(path + "/answer", { index: q.index, pickedIndex: null });
      setAnswered(q.index);
      setNotice("Time’s up.");
    });
  }, [q, left, answered, action.isPending, action.error, action.mutate, path]);
  const me = s?.players.find((p) => p.isMe);
  return (
    <>
      <div>
        <button onClick={close} disabled={action.isPending} className="secondary">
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
                <button
                  className="secondary inline-flex items-center justify-center gap-2"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(s.code);
                      setNotice("Code copied.");
                    } catch {
                      setNotice("Copy the invite code above manually.");
                    }
                  }}
                >
                  <Copy size={16} aria-hidden />
                  Copy code
                </button>
                {s.isCreator ? (
                  <>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const email = new FormData(e.currentTarget).get("email");
                        setNotice("");
                        action.mutate(async () => {
                          await request(path + "/invites", { email });
                          setNotice(
                            "Invitation saved. It will appear in the player’s Callit account.",
                          );
                        });
                      }}
                    >
                      <label>
                        Invite in Callit using the player’s email
                        <input required type="email" name="email" />
                      </label>
                      <button className="secondary" disabled={action.isPending}>
                        Invite
                      </button>
                    </form>
                    {s.invites.length > 0 && <small>Invited · {s.invites.join(", ")}</small>}
                    {s.players.length < 2 && <p>Waiting for another player to join.</p>}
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
                    Question {q.index + 1} of {s.questionCount} · {left}s remaining
                  </p>
                  <progress
                    aria-label="Seconds remaining"
                    className="w-full accent-[#eef20a]"
                    max={20}
                    value={left}
                  />
                  <h2>{q.question}</h2>
                  {left <= 0 && action.error && (
                    <button onClick={() => action.reset()}>Retry timeout</button>
                  )}
                  {q.options.map((o, i) => (
                    <button
                      key={i}
                      className="secondary"
                      disabled={action.isPending || answered === q.index || left <= 0}
                      onClick={() =>
                        action.mutate(async () => {
                          const result = await request<{ correct: boolean; correctIndex: number }>(
                            path + "/answer",
                            { index: q.index, pickedIndex: Date.now() < deadline ? i : null },
                          );
                          setAnswered(q.index);
                          setNotice(
                            result.correct
                              ? `Question ${q.index + 1} · Correct!`
                              : `Question ${q.index + 1} · Correct answer · ${q.options[result.correctIndex]}`,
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
            {s.status === "cancelled" && <p>The host cancelled this session.</p>}
            {s.status === "finished" && me && (
              <>
                <Trophy className="accent" size={36} aria-hidden />
                <h2>
                  {me.payoutCents > 0 ? "You won " + money(me.payoutCents) : "Session complete"}
                </h2>
                <p>
                  You scored {me.score} out of {s.questionCount}.
                </p>
                <button onClick={close}>Back to sessions</button>
              </>
            )}
            {notice && !ended && <p role="status">{notice}</p>}
          </article>
          <article>
            <h2 className="flex items-center gap-2">
              <Users size={22} aria-hidden />
              {s.status === "finished" ? "Final scores" : `Players (${s.players.length})`}
            </h2>
            {s.players.map((p, i) => (
              <div className="row" key={i}>
                <span>
                  {s.status === "finished" && (p.payoutCents > 0 ? "🏆 " : "")}
                  {p.name}
                  {p.isHost ? " · host" : ""}
                  {p.isMe ? " (you)" : ""}
                </span>
                <strong>
                  {s.status === "lobby" ? "Joined" : `${p.score} pts`}{" "}
                  {s.status === "live" && p.finished && "· Done"}{" "}
                  {p.payoutCents > 0 && money(p.payoutCents)}
                </strong>
              </div>
            ))}
          </article>
        </div>
      )}
    </>
  );
}
