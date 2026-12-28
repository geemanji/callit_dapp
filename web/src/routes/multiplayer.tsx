import { useSessions, useRoom } from "@/hooks/useSessions";
import { inviteCode, inviteLink } from "@/lib/invite-link";
import { createFileRoute } from "@tanstack/react-router";

import { Copy, Trophy, Users } from "lucide-react";

import { Player, CurrencyGuard, Status, Stake, Topic } from "@/player/ui";

import { useWallet } from "@/hooks/useWallet";

export const Route = createFileRoute("/multiplayer")({
  validateSearch: (search): { invite?: string } => {
    const invite = String(search["invite"] ?? "").toUpperCase();
    return /^[A-Z0-9]{6}$/.test(invite) ? { invite } : {};
  },
  component: () => (
    <Player title="Multiplayer">
      <CurrencyGuard>
        <WalletSessions />
      </CurrencyGuard>
    </Player>
  ),
});

function WalletSessions() {
  const { asset } = useWallet();
  return <Sessions key={asset.id} />;
}
function Sessions() {
  const { asset } = useWallet();
  const { money, id, open, preview, show, list, action, inspect, create, join } = useSessions();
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
              create(data);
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
            {asset.id === "NGN" && (
              <label>
                <input type="checkbox" name="publicRoom" /> Public room · anyone can join
              </label>
            )}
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
                defaultValue={
                  typeof window !== "undefined" ? inviteCode(window.location.search) : undefined
                }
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
          {asset.id === "NGN" && (
            <>
              <h3>Public rooms</h3>
              {list.data && !list.data.publicRooms?.length && <p>No open rooms yet.</p>}
              {list.data?.publicRooms?.map((room) => (
                <button
                  key={room.code}
                  className="secondary"
                  disabled={action.isPending}
                  onClick={() => inspect(room.code)}
                >
                  {room.topic} · {room.hostName} · {room.players} players ·{" "}
                  {room.funding === "each" ? money(room.stakeCents) : "Free to join"}
                </button>
              ))}
            </>
          )}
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
                onClick={() => join(preview)}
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
  const {
    money,
    room,
    action,
    s,
    q,
    notice,
    setNotice,
    answered,
    ended,
    left,
    me,
    invite,
    start,
    leave,
    answer,
  } = useRoom(id, close);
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
                <button
                  className="secondary"
                  onClick={async () => {
                    const link = inviteLink(
                      new URL("/sign-in", window.location.origin).href,
                      s.code,
                    );
                    try {
                      await navigator.clipboard.writeText(link);
                      setNotice("Invite link copied. Friends can sign in or create an account.");
                    } catch {
                      setNotice(link);
                    }
                  }}
                >
                  Copy invite link
                </button>
                {s.isCreator ? (
                  <>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const email = new FormData(e.currentTarget).get("email");
                        invite(email);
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
                    {s.invites.length > 0 && <small>Invited · {s.invites.join(", ")}</small>}
                    {s.players.length < 2 && <p>Waiting for another player to join.</p>}
                    <button
                      disabled={action.isPending || s.players.length < 2}
                      onClick={() => start()}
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
                      leave();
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
                      onClick={() => answer(i)}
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
